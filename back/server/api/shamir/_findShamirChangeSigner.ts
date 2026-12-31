import { createPublicKey, verify } from 'node:crypto';
import {
  ShamirChange,
  ShamirChangeSignature,
  ShamirShareholderFootprint,
} from './_configChangeSigning';

// DER header of an Ed25519 public key (SubjectPublicKeyInfo), to be followed by the 32 bytes of the raw key.
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

const isEd25519SignatureValid = (
  message: string,
  base64Signature: string,
  base64PublicKey: string,
): boolean => {
  try {
    const rawPublicKey = Buffer.from(base64PublicKey, 'base64');
    if (rawPublicKey.length !== 32) return false;
    const publicKey = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, rawPublicKey]),
      format: 'der',
      type: 'spki',
    });
    return verify(null, Buffer.from(message), publicKey, Buffer.from(base64Signature, 'base64'));
  } catch {
    // a malformed key or signature cannot verify anything
    return false;
  }
};

/**
 * Returns the shareholder whose signing key verifies this signature, or undefined if there is none.
 *
 * holderVaultId is deliberately ignored: it is not part of the signed message and, after a bank migration
 * (on-premise -> SaaS), an original vault id may also be the new id of another shareholder.
 *
 * The signed message must stay identical to the one built by the apps and by upsignon-pro-server. It contains the
 * config id at the time of signing: the current one, or the one declared in the change if signed before a migration.
 */
export const findShamirChangeSigner = (
  signature: ShamirChangeSignature,
  entitledSigners: ShamirShareholderFootprint[],
  config: { id: number; change: string },
): ShamirShareholderFootprint | undefined => {
  const declaredConfigId = (JSON.parse(config.change) as ShamirChange).thisShamirConfig.configId;
  const messages = [...new Set([config.id, declaredConfigId])].map((shamirConfigId) =>
    JSON.stringify({
      configChange: config.change,
      shamirConfigId,
      signedAt: signature.signedAt,
      approved: signature.approved,
    }),
  );
  return entitledSigners.find((s) =>
    messages.some((m) => isEd25519SignatureValid(m, signature.signature, s.vaultSigningPubKey)),
  );
};
