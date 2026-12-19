import bcrypt from 'bcryptjs';
import { audit } from './_lib/audit.js';
import {
  createSession,
  clearSessionCookie,
  destroySessionByToken,
  getSessionToken,
  getSessionUser,
  normalizeHash,
  requireAuth,
  setSessionCookie,
} from './_lib/auth.js';
import { execute, queryOne } from './_lib/db.js';
import { api, HttpError, getIp, ok, readBody, requireMethod } from './_lib/http.js';
import { cleanString } from './_lib/validation.js';

const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 900;
const BCRYPT_COST = Number(process.env.BCRYPT_COST || 12);

interface UserRow {
  user_id: number;
  username: string;
  password_hash: string;
  role: 'superadmin' | 'conference_admin' | 'viewer';
  full_name: string | null;
  email: string | null;
  conference_id: number | null;
  must_change_password: number | boolean;
}

/** POST /api/auth/login
 * POST /api/auth/logout
 * GET /api/auth/me */
export default api(async (req, res) => {
  const rawUrl = String((req as any).path || (req as any).url || '');
  const action = cleanString(req.query.action, 20).toLowerCase();
  const isLogin = action === 'login' || /^\/api\/auth\/login($|\/|\?)/.test(rawUrl);
  const isLogout = action === 'logout' || /^\/api\/auth\/logout($|\/|\?)/.test(rawUrl);
  const isMe = action === 'me' || /^\/api\/auth\/me($|\/|\?)/.test(rawUrl);
  const isPassword = action === 'password' || /^\/api\/password($|\/|\?)/.test(rawUrl);

  if (req.method === 'POST' && isLogin) {
    if (!requireMethod(req, res, ['POST'])) return;
    const body = readBody(req);
    const username = cleanString(body.username, 80);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      throw new HttpError(400, 'Please enter your username and password.');
    }

    const ip = getIp(req);

    const attempts = await queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM mg_login_attempts
       WHERE ip = ? AND attempted_at > DATE_SUB(NOW(), INTERVAL ? SECOND)`,
      [ip, LOCKOUT_SECONDS],
    );
    if (Number(attempts?.c || 0) >= MAX_ATTEMPTS) {
      await audit('LOGIN_FAILED', req, null, { username, reason: 'rate_limited' });
      throw new HttpError(429, 'Too many failed attempts. Please try again in 15 minutes.');
    }

    const user = await queryOne<UserRow>(
      'SELECT user_id, username, password_hash, role, full_name, email, conference_id, must_change_password FROM mg_users WHERE username = ? LIMIT 1',
      [username],
    );

    const valid = user ? await bcrypt.compare(password, normalizeHash(user.password_hash)) : false;

    if (!user || !valid) {
      await execute('INSERT INTO mg_login_attempts (ip, username) VALUES (?, ?)', [ip, username]);
      await audit('LOGIN_FAILED', req, null, { username });
      throw new HttpError(401, 'Invalid username or password. Please try again.');
    }

    await execute('DELETE FROM mg_login_attempts WHERE ip = ?', [ip]);
    await execute('UPDATE mg_users SET last_login_at = NOW() WHERE user_id = ?', [user.user_id]);

    const token = await createSession(user.user_id, req);
    setSessionCookie(res, token);

    const sessionUser = {
      user_id: Number(user.user_id),
      username: user.username,
      role: user.role,
      full_name: user.full_name,
      email: user.email,
      conference_id: user.conference_id ? Number(user.conference_id) : null,
      must_change_password: Boolean(user.must_change_password),
    };

    await audit('LOGIN', req, sessionUser, { username });
    ok(res, { user: sessionUser });
    return;
  }

  if (req.method === 'POST' && isLogout) {
    if (!requireMethod(req, res, ['POST'])) return;

    const user = await getSessionUser(req).catch(() => null);
    const token = getSessionToken(req);
    if (token) await destroySessionByToken(token);
    if (user) await audit('LOGOUT', req, user);

    clearSessionCookie(res);
    ok(res, { ok: true });
    return;
  }

  if (req.method === 'POST' && isPassword) {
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
    return;
  }

  if (req.method === 'GET' && isMe) {
    if (!requireMethod(req, res, ['GET'])) return;
    const user = await requireAuth(req, { allowMustChange: true });
    ok(res, { user });
    return;
  }

  throw new HttpError(405, 'Method not allowed.');
});

export const config = {
  runtime: 'nodejs',
} as const;
