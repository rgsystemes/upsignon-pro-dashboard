import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '../helpers/db';
import { update_admin_shamir_alerts } from './update_admin_shamir_alerts';

const adminId = '99999999-9999-4999-8999-999999999999';

const run = async (adminRole: string, body: unknown) => {
  const queries: Array<{ text: string; params?: any[] }> = [];
  let status: number | undefined;
  const res: any = {
    status(code: number) {
      status = code;
      return res;
    },
    json: () => res,
    end: () => res,
  };
  const originalQuery = db.query;
  db.query = (async (text: string, params?: any[]) => {
    queries.push({ text, params });
    return { rows: [], rowCount: 1 } as any;
  }) as any;
  try {
    await update_admin_shamir_alerts({ session: { adminRole }, body }, res);
  } finally {
    db.query = originalQuery;
  }
  return { status, queries };
};

test('update_admin_shamir_alerts refuses restricted_superadmin', async () => {
  const { status, queries } = await run('restricted_superadmin', {
    adminId,
    receivesShamirAlerts: false,
  });
  assert.equal(status, 401);
  assert.equal(queries.length, 0);
});

test('update_admin_shamir_alerts rejects an invalid body', async () => {
  const { status, queries } = await run('superadmin', { adminId, receivesShamirAlerts: 'no' });
  assert.equal(status, 400);
  assert.equal(queries.length, 0);
});

test('update_admin_shamir_alerts saves the preference', async () => {
  for (const receivesShamirAlerts of [true, false]) {
    const { status, queries } = await run('superadmin', { adminId, receivesShamirAlerts });
    assert.equal(status, 200);
    assert.equal(queries.length, 1);
    assert.match(queries[0].text, /UPDATE admins SET receives_shamir_alerts=\$1 WHERE id=\$2/);
    assert.deepEqual(queries[0].params, [receivesShamirAlerts, adminId]);
  }
});
