import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { execute, queryOne } from './db.js';
import { HttpError, getIp } from './http.js';

export type Role = 'superadmin' | 'conference_admin' | 'viewer';

export interface SessionUser {
  user_id: number;
  username: string;
  role: Role;
  full_name: string | null;
  email: string | null;
  conference_id: number | null;
  must_change_password: boolean;
}

const COOKIE_NAME = 'mg_sess';
const IDLE_SECONDS = Math.max(60, Number(process.env.SESSION_IDLE_SECONDS || 7200));

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function getSessionToken(req: VercelRequest): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[COOKIE_NAME] || null;
}

export function setSessionCookie(res: VercelResponse, token: string): void {
  const secure = process.env.NODE_ENV === 'production' || String(process.env.APP_URL || '').startsWith('https://');
  const parts = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${IDLE_SECONDS}`,
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: VercelResponse): void {
  const secure = process.env.NODE_ENV === 'production' || String(process.env.APP_URL || '').startsWith('https://');
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function createSession(
  userId: number,
  req: VercelRequest,
): Promise<string> {
  // Lazy cleanup of expired sessions
  await execute('DELETE FROM mg_sessions WHERE expires_at < NOW()');

  const token = crypto.randomBytes(32).toString('hex');
  const ua = String(req.headers['user-agent'] || '').slice(0, 255);
  await execute(
    `INSERT INTO mg_sessions (session_id, user_id, last_seen_at, expires_at, ip, user_agent)
     VALUES (?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ? SECOND), ?, ?)`,
    [hashToken(token), userId, IDLE_SECONDS, getIp(req), ua],
  );
  return token;
}

export async function destroySessionByToken(token: string): Promise<void> {
  await execute('DELETE FROM mg_sessions WHERE session_id = ?', [hashToken(token)]);
}

interface SessionRow {
  user_id: number;
  username: string;
  role: Role;
  full_name: string | null;
  email: string | null;
  conference_id: number | null;
  must_change_password: number | boolean;
}

/** Read the session cookie and return the current user, or null. Slides the idle timeout. */
export async function getSessionUser(req: VercelRequest): Promise<SessionUser | null> {
  const token = getSessionToken(req);
  if (!token) return null;

  const sessionId = hashToken(token);
  const row = await queryOne<SessionRow>(
    `SELECT u.user_id, u.username, u.role, u.full_name, u.email, u.conference_id, u.must_change_password
     FROM mg_sessions s
     JOIN mg_users u ON u.user_id = s.user_id
     WHERE s.session_id = ?
       AND s.expires_at > NOW()
       AND s.last_seen_at > DATE_SUB(NOW(), INTERVAL ? SECOND)`,
    [sessionId, IDLE_SECONDS],
  );

  if (!row) {
    await execute('DELETE FROM mg_sessions WHERE session_id = ?', [sessionId]);
    return null;
  }

  await execute(
    'UPDATE mg_sessions SET last_seen_at = NOW(), expires_at = DATE_ADD(NOW(), INTERVAL ? SECOND) WHERE session_id = ?',
    [IDLE_SECONDS, sessionId],
  );

  return {
    user_id: Number(row.user_id),
    username: row.username,
    role: row.role,
    full_name: row.full_name,
    email: row.email,
    conference_id: row.conference_id ? Number(row.conference_id) : null,
    must_change_password: Boolean(row.must_change_password),
  };
}

interface RequireOptions {
  allowMustChange?: boolean;
  roles?: Role[];
}

/** Require a signed-in user. Throws HttpError(401/403) on failure. */
export async function requireAuth(req: VercelRequest, opts: RequireOptions = {}): Promise<SessionUser> {
  const user = await getSessionUser(req);
  if (!user) throw new HttpError(401, 'Please sign in.');

  if (user.must_change_password && !opts.allowMustChange) {
    throw new HttpError(403, 'You must change your password before continuing.', 'MUST_CHANGE_PASSWORD');
  }
  if (opts.roles && !opts.roles.includes(user.role)) {
    throw new HttpError(403, 'Access denied.');
  }
  return user;
}

export function requireRole(user: SessionUser, roles: Role[]): void {
  if (!roles.includes(user.role)) throw new HttpError(403, 'Access denied.');
}

/** PHP `$2y$` hashes are compatible with bcryptjs once the prefix is normalised. */
export function normalizeHash(hash: string): string {
  return hash.replace(/^\$2y\$/, '$2b$');
}
