import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { db } from '../../helpers/db';
import { getShamirConfigs } from './shamir_configs';

const mockRes = () => {
  const calls: { status?: number; json?: any } = {};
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
      return this;
    },
  } as any;
};

const newSigner = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  // the raw key is the last 32 bytes of its DER encoding
  const key = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
  return { key, privateKey };
};
const aliceSigner = newSigner();
const bobSigner = newSigner();
const carolSigner = newSigner();
const keyAlice = aliceSigner.key;
const keyBob = bobSigner.key;
const keyCarol = carolSigner.key;

const signChange = (
  signer: ReturnType<typeof newSigner>,
  p: { change: string; shamirConfigId: number; holderVaultId: number; signedAt: string },
) => {
  const message = JSON.stringify({
    configChange: p.change,
    shamirConfigId: p.shamirConfigId,
    signedAt: p.signedAt,
    approved: true,
  });
  return {
    holderVaultId: p.holderVaultId,
    signedAt: p.signedAt,
    approved: true,
    signature: sign(null, Buffer.from(message), signer.privateKey).toString('base64'),
  };
};

const shareholder = (vaultId: number, key: string) => ({
  vaultId,
  vaultBankPublicId: 'bank-1',
  vaultSigningPubKey: key,
  nbShares: 1,
});
const footprint = (configId: number, minShares: number, shareholders: unknown[]) => ({
  configId,
  configName: `Shamir ${configId}`,
  bankPublicId: 'bank-1',
  createdAt: `2026-01-0${configId}T00:00:00.000Z`,
  minShares,
  supportEmail: 'support@bank.com',
  creatorEmail: 'admin@bank.com',
  shareholders,
});

// Bank migrated from another server: the changes keep the original vault ids (1, 2, 3), the current ones are
// 101 (alice) and 102 (bob). carol's vault was deleted.
const holders = [
  { id: 101, email: 'alice@bank.com', signing_public_key: keyAlice },
  { id: 102, email: 'bob@bank.com', signing_public_key: keyBob },
];
const banks = [{ public_id: 'bank-1', name: 'Bank One' }];
const config1 = footprint(1, 2, [
  shareholder(1, keyAlice),
  shareholder(2, keyBob),
  shareholder(3, keyCarol),
]);
const config2 = footprint(2, 1, [shareholder(1, keyAlice)]);
const change2 = JSON.stringify({ previousShamirConfig: config1, thisShamirConfig: config2 });
const configs = [
  {
    id: 12,
    name: 'Shamir 2',
    is_active: true,
    created_at: config2.createdAt,
    change: change2,
    change_signatures: [
      // before the migration (original config id)
      signChange(carolSigner, {
        change: change2,
        shamirConfigId: 2,
        holderVaultId: 3,
        signedAt: 'date1',
      }),
      // after the migration (current config id)
      signChange(bobSigner, {
        change: change2,
        shamirConfigId: 12,
        holderVaultId: 102,
        signedAt: 'date2',
      }),
    ],
    shareholder_emails: '{"1":"old-alice@bank.com"}',
  },
  {
    id: 11,
    name: 'Shamir 1',
    is_active: false,
    created_at: config1.createdAt,
    change: JSON.stringify({ previousShamirConfig: null, thisShamirConfig: config1 }),
    change_signatures: null,
    shareholder_emails: '{"3":"carol@bank.com"}',
  },
];

/** Calls the route with a fake database containing these configs. */
const callGetShamirConfigs = async (dbConfigs: unknown[], dbHolders: unknown[] = holders) => {
  let nbQueries = 0;
  const originalQuery = db.query;
  db.query = (async (text: string, params: any[]) => {
    nbQueries++;
    let rows: unknown[];
    if (text.includes('FROM shamir_configs')) rows = dbConfigs;
    else if (text.includes('FROM shamir_holders')) {
      // only the holders of this bank's configs, never a search among all users
      assert.match(text, /WHERE sc\.bank_id = \$1/);
      assert.deepEqual(params, [1]);
      rows = dbHolders;
    } else if (text.includes('FROM banks')) {
      rows = banks.filter((b) => params[0].includes(b.public_id));
    } else throw new Error(`Unexpected query: ${text}`);
    return { rows, rowCount: rows.length } as any;
  }) as any;
  const res = mockRes();
  try {
    await getShamirConfigs({ proxyParamsBankId: 1 } as any, res);
  } finally {
    db.query = originalQuery;
  }
  return { res, nbQueries };
};

test('getShamirConfigs identifies shareholders by signing key with a constant number of queries', async () => {
  const { res, nbQueries } = await callGetShamirConfigs(configs);
  assert.equal(res.calls.status, 200);
  const [c2, c1] = res.calls.json.configs;
  const alice = { vaultId: 101, signingPubKey: keyAlice, email: 'alice@bank.com' };
  const bob = { vaultId: 102, signingPubKey: keyBob, email: 'bob@bank.com' };
  const carol = { vaultId: null, signingPubKey: keyCarol, email: 'carol@bank.com' };
  const bankName = 'Bank One';
  assert.deepEqual(c2.shareholders, [{ ...alice, nbShares: 1, bankName }]);
  assert.deepEqual(c2.signers, [
    { ...carol, bankName, approved: true },
    { ...bob, bankName, approved: true },
  ]);
  assert.equal(c2.approvedAt, 'date2');
  assert.deepEqual(
    c1.shareholders,
    [alice, bob, carol].map((s) => ({ ...s, nbShares: 1, bankName })),
  );
  assert.deepEqual(c1.signers, []);
  assert.equal(nbQueries, 3);
});

test('getShamirConfigs attributes signatures by key when holderVaultId is the id of another shareholder', async () => {
  // carol's original vault id is now bob's
  const signature = signChange(carolSigner, {
    change: change2,
    shamirConfigId: 2,
    holderVaultId: 102,
    signedAt: 'date1',
  });
  const { res } = await callGetShamirConfigs([
    { ...configs[0], change_signatures: [signature] },
    configs[1],
  ]);
  assert.deepEqual(
    res.calls.json.configs[0].signers.map((s: any) => s.signingPubKey),
    [keyCarol],
  );
});

test('getShamirConfigs neither attributes nor counts invalid signatures', async () => {
  const valid = configs[0].change_signatures!;
  const { res } = await callGetShamirConfigs([
    { ...configs[0], change_signatures: [valid[0], { ...valid[1], signedAt: 'tampered' }] },
    configs[1],
  ]);
  const [c2] = res.calls.json.configs;
  assert.deepEqual(
    c2.signers.map((s: any) => s.email),
    ['carol@bank.com', '?'],
  );
  assert.equal(c2.approvedAt, null);
});

test('getShamirConfigs uses the recorded email when several holders declare the same signing key', async () => {
  const { res } = await callGetShamirConfigs(configs, [
    ...holders,
    { id: 103, email: 'mallory@bank.com', signing_public_key: keyAlice },
  ]);
  const [alice] = res.calls.json.configs[0].shareholders;
  assert.equal(alice.email, 'old-alice@bank.com');
  assert.equal(alice.vaultId, null);
});
