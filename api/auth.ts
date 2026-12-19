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
  if (req.method === 'POST' && /^\/api\/auth\/login($|\/(?=\?|$)|\?)/.test((req as any).path || (req as any).url)) {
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

  if (req.method === 'POST' && /^\/api\/auth\/logout($|\/(?=\?|$)|\?)/.test((req as any).path || (req as any).url)) {
    if (!requireMethod(req, res, ['POST'])) return;

    const user = await getSessionUser(req).catch(() => null);
    const token = getSessionToken(req);
    if (token) await destroySessionByToken(token);
    if (user) await audit('LOGOUT', req, user);

    clearSessionCookie(res);
    ok(res, { ok: true });
    return;
  }

  if (req.method === 'GET' && /^\/api\/auth\/me($|\/(?=\?|$)|\?)/.test((req as any).path || (req as any).url)) {
    if (!requireMethod(req, res, ['GET'])) return;
    const user = await requireAuth(req, { allowMustChange: true });
    ok(res, { user });
    return;
  }
});

export const config = {
  runtime: 'experimental-edge',
} as const;
