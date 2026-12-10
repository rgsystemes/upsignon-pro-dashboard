import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '../helpers/db';
import { deactivate_bank } from './deactivate_bank';
import { reactivate_bank } from './reactivate_bank';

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
  } as any;
};

test('deactivate_bank refuses restricted_superadmin', async () => {
  const res = mockRes();
  await deactivate_bank({ session: { adminRole: 'restricted_superadmin' }, params: { id: '1' } } as any, res);
  assert.equal(res.calls.status, 401);
});

test('deactivate_bank sets banks.deactivated=true for superadmin', async () => {
  const queries: Array<{ text: string; params?: any[] }> = [];
  const originalQuery = db.query;
  db.query = (async (text: string, params?: any[]) => {
    queries.push({ text, params });
    return { rows: [], rowCount: 0 } as any;
  }) as any;
  try {
    const res = mockRes();
    await deactivate_bank({ session: { adminRole: 'superadmin' }, params: { id: '42' } } as any, res);
    assert.equal(res.calls.status, 200);
    assert.equal(queries.length, 1);
    assert.match(queries[0].text, /UPDATE banks SET deactivated=true WHERE id=\$1/);
    assert.deepEqual(queries[0].params, ['42']);
  } finally {
    db.query = originalQuery;
  }
});

test('reactivate_bank clears banks.deactivated for superadmin', async () => {
  const queries: Array<{ text: string; params?: any[] }> = [];
  const originalQuery = db.query;
  db.query = (async (text: string, params?: any[]) => {
    queries.push({ text, params });
    return { rows: [], rowCount: 0 } as any;
  }) as any;
  try {
    const res = mockRes();
    await reactivate_bank({ session: { adminRole: 'superadmin' }, params: { id: '42' } } as any, res);
    assert.equal(res.calls.status, 200);
    assert.match(queries[0].text, /UPDATE banks SET deactivated=null WHERE id=\$1/);
  } finally {
    db.query = originalQuery;
  }
});
