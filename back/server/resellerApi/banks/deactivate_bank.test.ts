import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '../../helpers/db';
import * as securityChecks from '../helpers/securityChecks';
import { deactivate_bank } from './deactivate_bank';

const mockRes = () => {
  const calls: { status?: number; json?: unknown; ended?: boolean } = {};
  return {
    calls,
    status(code: number) {
      calls.status = code;
      return this;
    },
    json(body: unknown) {
      calls.json = body;
      return this;
    },
    end() {
      calls.ended = true;
      return this;
    },
    sendStatus(code: number) {
      calls.status = code;
      calls.ended = true;
      return this;
    },
  } as any;
};

test('deactivate_bank (reseller api) refuses restricted_superadmin', async () => {
  const res = mockRes();
  await deactivate_bank(
    { session: { adminRole: 'restricted_superadmin' }, params: { id: '1' }, proxyParamsResellerId: 'r1' } as any,
    res,
  );
  assert.equal(res.calls.status, 401);
});

test('deactivate_bank (reseller api) refuses a reseller admin without ownership', async () => {
  const originalHasOwnership = securityChecks.hasResellerOwnership;
  (securityChecks as any).hasResellerOwnership = async () => false;
  try {
    const res = mockRes();
    await deactivate_bank(
      { session: { adminRole: 'admin' }, params: { id: '1' }, proxyParamsResellerId: 'r1' } as any,
      res,
    );
    assert.equal(res.calls.status, 401);
  } finally {
    (securityChecks as any).hasResellerOwnership = originalHasOwnership;
  }
});

test('deactivate_bank (reseller api) allows an owning reseller admin', async () => {
  const originalHasOwnership = securityChecks.hasResellerOwnership;
  const originalBankBelongsToReseller = securityChecks.bankBelongsToReseller;
  const originalQuery = db.query;
  (securityChecks as any).hasResellerOwnership = async () => true;
  (securityChecks as any).bankBelongsToReseller = async () => true;
  const queries: Array<{ text: string; params?: any[] }> = [];
  db.query = (async (text: string, params?: any[]) => {
    queries.push({ text, params });
    return { rows: [], rowCount: 0 } as any;
  }) as any;
  try {
    const res = mockRes();
    await deactivate_bank(
      { session: { adminRole: 'admin' }, params: { id: '7' }, proxyParamsResellerId: 'r1' } as any,
      res,
    );
    assert.equal(res.calls.status, 200);
    assert.match(queries[0].text, /UPDATE banks SET deactivated=true WHERE id=\$1/);
    assert.deepEqual(queries[0].params, ['7']);
  } finally {
    (securityChecks as any).hasResellerOwnership = originalHasOwnership;
    (securityChecks as any).bankBelongsToReseller = originalBankBelongsToReseller;
    db.query = originalQuery;
  }
});
