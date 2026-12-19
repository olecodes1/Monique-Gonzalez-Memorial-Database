import bcrypt from 'bcryptjs';
import { audit } from './_lib/audit.js';
import { normalizeHash, requireAuth } from './_lib/auth.js';
import { execute, queryOne } from './_lib/db.js';
import { api, HttpError, ok, readBody, requireMethod } from './_lib/http.js';

const BCRYPT_COST = Number(process.env.BCRYPT_COST || 12);

/** POST /api/password — change password (forced on first login). */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['POST'])) return;
  const user = await requireAuth(req, { allowMustChange: true });
  const body = readBody(req);

  const currentPassword = typeof body.current_password === 'string' ? body.current_password : '';
  const newPassword = typeof body.new_password === 'string' ? body.new_password : '';
  const confirmPassword = typeof body.confirm_password === 'string' ? body.confirm_password : '';

  if (!user.must_change_password) {
    const row = await queryOne<{ password_hash: string }>(
      'SELECT password_hash FROM mg_users WHERE user_id = ?',
      [user.user_id],
    );
    const valid = row ? await bcrypt.compare(currentPassword, normalizeHash(row.password_hash)) : false;
    if (!valid) throw new HttpError(400, 'Current password is incorrect.');
  }

  if (newPassword.length < 8) {
    throw new HttpError(400, 'New password must be at least 8 characters.');
  }
  if (newPassword !== confirmPassword) {
    throw new HttpError(400, 'Passwords do not match.');
  }

  const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await execute(
    'UPDATE mg_users SET password_hash = ?, must_change_password = 0 WHERE user_id = ?',
    [hash, user.user_id],
  );
  await audit('CHANGE_PASSWORD', req, user);

  ok(res, { ok: true });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
