import express from 'express';
import { insert_bank } from './banks/insert_bank';
import { update_bank } from './banks/update_bank';
import { delete_bank } from './banks/delete_bank';
import { deactivate_bank } from './banks/deactivate_bank';
import { reactivate_bank } from './banks/reactivate_bank';
import { admins } from './admins/admins';
import { insert_admin } from './admins/insert_admin';
import { delete_admin } from './admins/delete_admin';
import { get_licences } from '../api/get_licences';
import { licenceAssign } from '../helpers/licence_assign';
import { licenceSummary } from '../helpers/licence-summary';
import { inviteRateLimiter, sendAdminInviteAuthenticated } from '../login/get_admin_invite';
import { resend_bank_setup_email } from './banks/resend_bank_setup_email';
import { hasResellerOwnership } from './helpers/securityChecks';

export const resellerApiRouter = express.Router();

resellerApiRouter.use(async (req: any, res: any, next) => {
  const resellerId = req.proxyParamsResellerId;
  if (
    req.session.adminRole !== 'superadmin' &&
    req.session.adminRole !== 'restricted_superadmin' &&
    !(await hasResellerOwnership(req, resellerId))
  ) {
    console.error('Unauthorized for reseller ' + resellerId);
    return res.status(401).end();
  }
  next();
});

// BANKS
resellerApiRouter.post('/insert-bank', insert_bank);
resellerApiRouter.post('/update-bank', update_bank);
resellerApiRouter.post('/delete-bank/:id', delete_bank);
resellerApiRouter.post('/deactivate-bank/:id', deactivate_bank);
resellerApiRouter.post('/reactivate-bank/:id', reactivate_bank);
resellerApiRouter.post('/resend-bank-setup-email', resend_bank_setup_email);

// ADMINS
resellerApiRouter.get('/reseller-admins', admins);
resellerApiRouter.post('/insert-reseller-admin', insert_admin);
resellerApiRouter.post('/delete-reseller-admin/:adminId', delete_admin);
resellerApiRouter.post(
  '/send_admin_invite_if_exists',
  inviteRateLimiter,
  sendAdminInviteAuthenticated,
);

// LICENCES
resellerApiRouter.get('/licences', (req, res) => get_licences(req, res, false));
resellerApiRouter.post('/licences-assign', (req, res) => licenceAssign(req, res, false));
resellerApiRouter.post('/licence-summary', (req, res) => licenceSummary(req, res, false));
