import { db } from '../helpers/db';
import { logError } from '../helpers/logger';

export const deactivate_bank = async (req: any, res: any): Promise<void> => {
  try {
    if (req.session.adminRole !== 'superadmin') {
      res.status(401).json({ error: 'Not allowed for restricted superadmin' });
      return;
    }
    await db.query(`UPDATE banks SET deactivated=true WHERE id=$1`, [req.params.id]);
    res.status(200).end();
  } catch (e) {
    logError('deactivate_bank', e);
    res.status(400).end();
  }
};
