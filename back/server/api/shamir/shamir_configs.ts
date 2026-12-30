import { Request, Response } from 'express';
import { db } from '../../helpers/db';
import { logError } from '../../helpers/logger';
import {
  ShamirChange,
  ShamirChangeSignature,
  ShamirShareholderFootprint,
} from './_configChangeSigning';
import { findShamirChangeSigner } from './_findShamirChangeSigner';

export const getShamirConfigs = async (req: Request, res: Response): Promise<void> => {
  try {
    const allConfigsRes = await db.query(
      `SELECT * FROM shamir_configs WHERE bank_id=$1 ORDER BY created_at DESC`,
      // @ts-ignore
      [req.proxyParamsBankId],
    );
    const activeConfigCreateDate = allConfigsRes.rows.find((c) => c.is_active)?.created_at;
    const directory = await fetchShareholderDirectory(
      allConfigsRes.rows,
      // @ts-ignore
      req.proxyParamsBankId,
    );
    const configs = allConfigsRes.rows.map((c) =>
      getEnhancedConfig(c, activeConfigCreateDate, allConfigsRes.rows, directory),
    );

    res.status(200).json({
      configs,
    });
  } catch (e) {
    logError('getShamirConfigs', e);
    res.status(400).end();
  }
};

type ShamirRawConfig = {
  id: number;
  name: string;
  min_shares: number;
  bank_id: number;
  created_at: string;
  support_email: string;
  creator_email: string;
  change_signatures: ShamirChangeSignature[];
  change: string;
  is_active: boolean;
  shareholder_emails: string;
};

/**
 * Returns the config of the same bank whose own footprint is the previousShamirConfig of this change.
 *
 * NB: never use previousShamirConfig.configId to look up a config: after a bank migration
 * (on-premise -> SaaS) that id may designate a config of another bank.
 */
const findPreviousConfigInBank = (
  change: ShamirChange,
  bankConfigs: ShamirRawConfig[],
): ShamirRawConfig | null => {
  if (change.previousShamirConfig == null) return null;
  const expectedFootprint = JSON.stringify(change.previousShamirConfig);
  return (
    bankConfigs.find((c) => {
      try {
        return (
          JSON.stringify((JSON.parse(c.change) as ShamirChange).thisShamirConfig) ===
          expectedFootprint
        );
      } catch {
        return false;
      }
    }) || null
  );
};

type ShareholderDirectory = {
  shareholderBySigningKey: Map<string, { id: number; email: string }>;
  bankNameByPublicId: Map<string, string>;
};

/**
 * Fetches in two queries the current data of all the shareholders and banks involved in these configs.
 *
 * Shareholders are identified by their signing public key, NOT by the vault ids declared in the change:
 * after a bank migration (on-premise -> SaaS), these ids are those of the original server
 * and may designate users of another bank on this server.
 *
 * SECURITY: only the registered holders of the bank's configs are considered. Any user can declare any signing public
 * key for their own vault, so searching this key among all users would let them pass for a shareholder.
 * A key declared by several holders is omitted, since its real owner cannot be determined.
 */
const fetchShareholderDirectory = async (
  configs: ShamirRawConfig[],
  bankId: number,
): Promise<ShareholderDirectory> => {
  const bankPublicIds = new Set<string>();
  for (const config of configs) {
    const change = JSON.parse(config.change) as ShamirChange;
    for (const sh of [
      ...(change.previousShamirConfig?.shareholders || []),
      ...change.thisShamirConfig.shareholders,
    ]) {
      bankPublicIds.add(sh.vaultBankPublicId);
    }
  }

  const [shareholdersRes, banksRes] = await Promise.all([
    db.query(
      `SELECT DISTINCT u.id, u.email, u.signing_public_key
      FROM shamir_holders AS sh
      INNER JOIN shamir_configs AS sc ON sc.id = sh.shamir_config_id
      INNER JOIN users AS u ON u.id = sh.vault_id
      WHERE sc.bank_id = $1 AND u.signing_public_key IS NOT NULL`,
      [bankId],
    ),
    db.query('SELECT public_id, name FROM banks WHERE public_id = ANY($1)', [[...bankPublicIds]]),
  ]);
  const nbHoldersByKey = new Map<string, number>();
  for (const u of shareholdersRes.rows) {
    nbHoldersByKey.set(u.signing_public_key, (nbHoldersByKey.get(u.signing_public_key) || 0) + 1);
  }
  return {
    shareholderBySigningKey: new Map(
      shareholdersRes.rows
        .filter((u) => nbHoldersByKey.get(u.signing_public_key) === 1)
        .map((u) => [u.signing_public_key, { id: u.id, email: u.email }]),
    ),
    bankNameByPublicId: new Map(banksRes.rows.map((b) => [b.public_id, b.name])),
  };
};

const getEnhancedConfig = (
  config: ShamirRawConfig,
  activeConfigCreateDate: string,
  bankConfigs: ShamirRawConfig[],
  directory: ShareholderDirectory,
): {
  id: number;
  name: string;
  creatorEmail: string;
  minShares: number;
  supportEmail: string;
  createdAt: string;
  shareholders: {
    vaultId: number | null;
    signingPubKey: string;
    email: string;
    nbShares: number;
    bankName: string;
  }[];
  isActive: boolean;
  approvedAt: string | null;
  isPending: boolean;
  signers: {
    vaultId: number | null;
    signingPubKey: string | null;
    email: string | null;
    bankName: string | null;
    approved: boolean;
  }[];
} => {
  const parseShareholderEmails = (
    shareholderEmailsRaw: string | null | undefined,
  ): { [vaultId: number]: string } => {
    if (!shareholderEmailsRaw || !shareholderEmailsRaw.trim()) {
      return {};
    }
    try {
      return JSON.parse(shareholderEmailsRaw) as { [vaultId: number]: string };
    } catch {
      return {};
    }
  };

  const change = JSON.parse(config.change) as ShamirChange;
  const shareholderEmails = parseShareholderEmails(config.shareholder_emails);
  const thisConfigShareholders = change.thisShamirConfig.shareholders;
  const thisConfigEnhancedShareholders = thisConfigShareholders.map(
    (sh: ShamirShareholderFootprint) => {
      const currentShareholder = directory.shareholderBySigningKey.get(sh.vaultSigningPubKey);
      return {
        vaultId: currentShareholder?.id ?? null,
        signingPubKey: sh.vaultSigningPubKey,
        email: currentShareholder?.email || shareholderEmails[sh.vaultId],
        nbShares: sh.nbShares,
        bankName: directory.bankNameByPublicId.get(sh.vaultBankPublicId) || '?',
      };
    },
  );

  const allSignatures = config.change_signatures || [];
  const approvingSignatures = allSignatures?.filter((s) => s.approved);
  const signingShareholders = (change.previousShamirConfig || change.thisShamirConfig).shareholders;
  const signingMinShares = (change.previousShamirConfig || change.thisShamirConfig).minShares;
  let approvedAt = null;
  let cumulatedApprovingShares = 0;
  const countedSigningKeys = new Set<string>();
  for (let i = 0; i < approvingSignatures.length; i++) {
    const cs = approvingSignatures[i];
    const sh = findShamirChangeSigner(cs, signingShareholders, config);
    if (!sh || countedSigningKeys.has(sh.vaultSigningPubKey)) continue;
    countedSigningKeys.add(sh.vaultSigningPubKey);
    cumulatedApprovingShares += sh.nbShares || 0;
    if (cumulatedApprovingShares >= signingMinShares) {
      approvedAt = cs.signedAt;
      break;
    }
  }

  let signers: {
    vaultId: number | null;
    signingPubKey: string | null;
    email: string | null;
    bankName: string | null;
    approved: boolean;
  }[] = [];
  if (change.previousShamirConfig != null) {
    const previousConfig = findPreviousConfigInBank(change, bankConfigs);
    const prevConfShareHolderEmails = parseShareholderEmails(previousConfig?.shareholder_emails);
    signers = allSignatures.map((as) => {
      const prevShareholder = findShamirChangeSigner(as, signingShareholders, config);
      if (!prevShareholder) {
        // should never happen: no entitled shareholder made this signature
        return {
          vaultId: null,
          signingPubKey: null,
          email: '?',
          bankName: '?',
          approved: as.approved,
        };
      }

      const currentShareholder = directory.shareholderBySigningKey.get(
        prevShareholder.vaultSigningPubKey,
      );
      return {
        vaultId: currentShareholder?.id ?? null,
        signingPubKey: prevShareholder.vaultSigningPubKey,
        email: currentShareholder?.email || prevConfShareHolderEmails[prevShareholder.vaultId],
        bankName: directory.bankNameByPublicId.get(prevShareholder.vaultBankPublicId) || '?',
        approved: as.approved,
      };
    });
  }

  return {
    id: config.id,
    name: config.name,
    creatorEmail: change.thisShamirConfig.creatorEmail,
    minShares: change.thisShamirConfig.minShares,
    supportEmail: change.thisShamirConfig.supportEmail,
    createdAt: change.thisShamirConfig.createdAt,
    shareholders: thisConfigEnhancedShareholders,
    isActive: config.is_active,
    approvedAt,
    isPending: !config.is_active && activeConfigCreateDate < config.created_at,
    signers,
  };
};
