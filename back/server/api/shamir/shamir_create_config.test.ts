import assert from 'node:assert/strict';
import test from 'node:test';
import { db } from '../../helpers/db';
import { shamirCreateConfig } from './shamir_create_config';

/** Calls the route with a fake database and returns the response status and the executed queries. */
const createConfig = async (selectedHolderIds: unknown[]) => {
  const queries: string[] = [];
  let status: number | undefined;
  const res = {
    status(code: number) {
      status = code;
      return this;
    },
    end() {
      return this;
    },
  } as any;
  const originalQuery = db.query;
  db.query = (async (text: string) => {
    queries.push(text);
    let rows: unknown[] = [];
    if (text.includes('INSERT INTO shamir_configs')) rows = [{ id: 1, created_at: new Date() }];
    else if (/COUNT/i.test(text)) rows = [{ count: 0 }];
    else if (text.includes('FROM banks')) rows = [{ name: 'Bank', public_id: 'bank-1' }];
    return { rows, rowCount: rows.length } as any;
  }) as any;
  try {
    await shamirCreateConfig(
      {
        session: { adminRole: 'superadmin', adminEmail: 'admin@bank.com' },
        proxyParamsBankId: 1,
        body: { minShares: 2, selectedHolderIds, supportEmail: 'support@bank.com' },
        headers: {},
      } as any,
      res,
    );
  } finally {
    db.query = originalQuery;
  }
  return { status, queries };
};

test('shamirCreateConfig refuses a shareholder selected several times', async () => {
  for (const ids of [
    [5, 5],
    [5, 6, 5],
    [5, '5'],
  ]) {
    const { status, queries } = await createConfig(ids);
    assert.equal(status, 400);
    assert.deepEqual(queries, []);
  }
});

test('shamirCreateConfig accepts distinct shareholders', async () => {
  const { status, queries } = await createConfig([5, 6]);
  assert.equal(status, 200);
  assert.equal(queries.filter((q) => q.includes('INSERT INTO shamir_holders')).length, 2);
});
