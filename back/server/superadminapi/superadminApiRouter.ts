import express from 'express';
import { delete_admin } from './delete_admin';
import { delete_bank } from './delete_bank';
import { get_banks } from './get_banks';
import { update_bank_as_superadmin } from './update_bank';
import { deactivate_bank } from './deactivate_bank';
import { reactivate_bank } from './reactivate_bank';
import { get_admins } from './get_admins';
import { insert_bank } from './insert_bank';
import { insert_admin } from './insert_admin';
import { update_setting } from './update_setting';
import { update_admin_bank } from './update_admin_bank';
import { get_password_reset_requests } from '../api/get_password_reset_requests';
import { count_password_reset_requests } from '../api/count_password_reset_requests';
import { delete_pwd_reset_request } from '../api/delete_pwd_reset_request';
import { grant_pwd_reset_request } from '../api/grant_pwd_reset_request';
import { update_admin_role } from './update_admin_role';
import { update_admin_shamir_alerts } from './update_admin_shamir_alerts';
import { get_password_stats } from '../api/get_password_stats';
import { get_usage_stats } from '../api/get_usage_stats';
import { get_setting } from './get_setting';
import { test_email } from './test_email';
import { extract_database } from '../api/extract_database';
import { extract_emails_for_duplicate_passwords } from '../api/extract_emails_for_duplicate_passwords';
import { extract_emails_for_weak_passwords } from '../api/extract_emails_for_weak_passwords';
import { extract_emails_for_medium_passwords } from '../api/extract_emails_for_medium_passwords';
import { extract_emails_for_shared_device } from '../api/extract_emails_for_shared_device';
import { extract_emails_for_long_unused } from '../api/extract_emails_for_long_unused';
import { send_email, send_email_precheck } from '../api/send_email';
import { extract_emails_msi_install } from '../api/extract_emails_msi_install';
import { get_licences } from '../api/get_licences';
import { extract_admins } from '../api/extract_admins';
import { get_resellers } from './reseller/get_resellers';
import { add_reseller } from './reseller/add_reseller';
import { update_reseller } from './reseller/update_reseller';
import { delete_reseller } from './reseller/delete_reseller';
import { update_admin_reseller } from './update_admin_reseller';
import { licenceAssign } from '../helpers/licence_assign';
import { startPullLicences } from './start_pull_licences';
import { licenceSummary } from '../helpers/licence-summary';
import { inviteRateLimiter, sendAdminInviteAuthenticated } from '../login/get_admin_invite';

export const superadminApiRouter = express.Router();

superadminApiRouter.use(async (req: any, res: any, next) => {
  if (req.session.adminRole !== 'superadmin' && req.session.adminRole !== 'restricted_superadmin') {
    return res.status(401).end();
  }
  next();
});

superadminApiRouter.post('/test-email', test_email);

// ADMIN USERS
superadminApiRouter.get('/admins', get_admins);
superadminApiRouter.post('/insert-admin', insert_admin);
superadminApiRouter.post('/delete-admin/:id', delete_admin);
superadminApiRouter.post('/update-admin-bank', update_admin_bank);
superadminApiRouter.post('/update-admin-reseller', update_admin_reseller);
superadminApiRouter.post('/update-admin-role', update_admin_role);
superadminApiRouter.post('/update-admin-shamir-alerts', update_admin_shamir_alerts);
superadminApiRouter.post(
  '/send_admin_invite_if_exists',
  inviteRateLimiter,
  sendAdminInviteAuthenticated,
);

// BANKS
superadminApiRouter.get('/banks', get_banks);
superadminApiRouter.post('/insert-bank', insert_bank);
superadminApiRouter.post('/update-bank', update_bank_as_superadmin);
superadminApiRouter.post('/delete-bank/:id', delete_bank);
superadminApiRouter.post('/deactivate-bank/:id', deactivate_bank);
superadminApiRouter.post('/reactivate-bank/:id', reactivate_bank);

// RESELLERS
superadminApiRouter.get('/resellers', get_resellers);
superadminApiRouter.post('/add-reseller', add_reseller);
superadminApiRouter.post('/update-reseller', update_reseller);
superadminApiRouter.post('/delete-reseller/:id', delete_reseller);

// SETTINGS
superadminApiRouter.post('/get-setting', get_setting);
superadminApiRouter.post('/update-setting', update_setting);

// Password reset requests
superadminApiRouter.get('/count-password-reset-requests', (req, res) => {
  count_password_reset_requests(req, res, true);
});
superadminApiRouter.post('/get-password-reset-requests', (req, res) => {
  get_password_reset_requests(req, res, true);
});
superadminApiRouter.post('/delete-pwd-reset-request/:requestId', (req, res) => {
  delete_pwd_reset_request(req, res, true);
});
superadminApiRouter.post('/grant-pwd-reset-request/:requestId', (req, res) => {
  grant_pwd_reset_request(req, res, true);
});

// Extracts
superadminApiRouter.get('/extract-database', (req, res) => extract_database(req, res, true));
superadminApiRouter.get('/extract-admins', (req, res) => extract_admins(req, res));
superadminApiRouter.get('/extract-emails-for-duplicate-passwords', (req, res) =>
  extract_emails_for_duplicate_passwords(req, res, true),
);
superadminApiRouter.get('/extract-emails-for-weak-passwords', (req, res) =>
  extract_emails_for_weak_passwords(req, res, true),
);
superadminApiRouter.get('/extract-emails-for-medium-passwords', (req, res) =>
  extract_emails_for_medium_passwords(req, res, true),
);
superadminApiRouter.get('/extract-emails-for-shared-device', (req, res) =>
  extract_emails_for_shared_device(req, res, true),
);
superadminApiRouter.get('/extract-emails-for-long-unused', (req, res) =>
  extract_emails_for_long_unused(req, res, true),
);
superadminApiRouter.get('/extract-emails-msi-install', (req, res) =>
  extract_emails_msi_install(req, res, true),
);

// Send emails
superadminApiRouter.post('/send-email-precheck', (req, res) => send_email_precheck(req, res, true));
superadminApiRouter.post('/send-email', (req, res) => send_email(req, res, true));

// Stats
superadminApiRouter.get('/get-password-stats', (req, res) => {
  get_password_stats(req, res, true);
});
superadminApiRouter.get('/get-usage-stats', (req, res) => get_usage_stats(req, res, true));

// Licences
superadminApiRouter.get('/licences', (req, res) => get_licences(req, res, true));
superadminApiRouter.post('/licences-assign', (req, res) => licenceAssign(req, res, true));
superadminApiRouter.post('/start-pull-licences', startPullLicences);
superadminApiRouter.post('/licence-summary', (req, res) => licenceSummary(req, res, true));
