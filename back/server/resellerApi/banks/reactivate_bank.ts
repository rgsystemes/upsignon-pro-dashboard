import { db } from '../../helpers/db';
import { logError } from '../../helpers/logger';
import { bankBelongsToReseller, hasResellerOwnership } from '../helpers/securityChecks';

export const reactivate_bank = async (req: any, res: any): Promise<void> => {
  try {
    if (req.session.adminRole === 'restricted_superadmin') {
      res.status(401).json({ error: 'Not allowed for restricted superadmin' });
      return;
    }
    const resellerId = req.proxyParamsResellerId;
    const bankId = req.params.id;
    if (req.session.adminRole !== 'superadmin') {
      const isOwner = await hasResellerOwnership(req, resellerId);
      if (!isOwner) {
        res.sendStatus(401);
        return;
      }
      const bankInScope = await bankBelongsToReseller(bankId, resellerId);
      if (!bankInScope) {
        res.sendStatus(401);
        return;
      }
    }
    await db.query(`UPDATE banks SET deactivated=null WHERE id=$1`, [bankId]);
    res.status(200).end();
  } catch (e) {
    logError('reactivate_bank', e);
    res.status(400).end();
  }
};
