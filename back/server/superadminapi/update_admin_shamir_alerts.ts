import Joi from 'joi';
import { db } from '../helpers/db';
import { logError } from '../helpers/logger';

export const update_admin_shamir_alerts = async (req: any, res: any): Promise<void> => {
  try {
    if (req.session.adminRole !== 'superadmin') {
      res.status(401).json({ error: 'Not allowed for restricted superadmin' });
      return;
    }

    const validatedBody = Joi.attempt(
      req.body,
      Joi.object({
        adminId: Joi.string().uuid().required(),
        receivesShamirAlerts: Joi.boolean().strict().required(),
      }),
    );

    await db.query('UPDATE admins SET receives_shamir_alerts=$1 WHERE id=$2', [
      validatedBody.receivesShamirAlerts,
      validatedBody.adminId,
    ]);
    res.status(200).end();
  } catch (e) {
    if (e instanceof Joi.ValidationError) {
      res.status(400).json({ error: 'Invalid input', details: e.details });
      return;
    }
    logError('update_admin_shamir_alerts', e);
    res.status(400).end();
  }
};
