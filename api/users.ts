import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, readBody, requireMethod } from './_lib/http.js';
import {
  assertValid,
  cleanEmail,
  cleanInt,
  cleanString,
  enumOrNull,
  isHttpsUrl,
} from './_lib/validation.js';
import bcrypt from 'bcryptjs';

const ROLES = ['superadmin', 'conference_admin', 'viewer'] as const;

/** GET /api/users — list users. POST /api/users — create admin user. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST'])) return;

  if (req.method === 'GET') {
    const user = await requireAuth(req, { roles: ['superadmin'], allowMustChange: true });
    const rows = await query<{ user_id: number; username: string; role: string; full_name: string | null; email: string | null; conference_id: number | null; must_change_password: number | boolean; created_at: string }>(
      `SELECT user_id, username, role, full_name, email, conference_id, must_change_password, created_at
       FROM mg_users
       ORDER BY created_at DESC`
    );
    ok(res, { users: rows.map((r) => ({
      user_id: r.user_id,
      username: r.username,
      role: r.role,
      full_name: r.full_name,
      email: r.email,
      conference_id: r.conference_id,
      must_change_password: Boolean(r.must_change_password),
      created_at: r.created_at,
    }))});
    return;
  }

  // POST — create a new admin user. Superadmin only.
  const currentUser = await requireAuth(req, { roles: ['superadmin'], allowMustChange: true });
  const body = readBody(req);
  const errors: string[] = [];

  const username = cleanString(body.username, 80);
  if (!username) errors.push('Username is required.');
  const existingUsername = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM mg_users WHERE username = ?',
    [username]
  );
  if (existingUsername) errors.push('That username is already in use.');

  const passwordRaw = cleanString(body.password, 128);
  if (!passwordRaw || passwordRaw.length < 8) errors.push('Password must be at least 8 characters.');

  const roleRaw = body.role;
  const role = enumOrNull(roleRaw, ROLES);
  if (!role) errors.push('Role must be a valid admin role.');

  const fullName = cleanString(body.full_name, 255) || null;
  const email = cleanEmail(body.email) || null;

  const conferenceId = cleanInt(body.conference_id);
  const conferenceIdValue: number | null = conferenceId ?? null;

  assertValid(errors);

  const passwordHash = await bcrypt.hash(passwordRaw, 12);

  const result = await execute(
    `INSERT INTO mg_users (username, password_hash, role, full_name, email, conference_id, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [username, passwordHash, role, fullName, email, conferenceIdValue]
  );

  await audit('ADD_USER', req, currentUser, {
    user_id: result.insertId,
    username,
    role,
  });

  ok(res, {
    user_id: result.insertId,
    username,
    role,
    must_change_password: true,
  }, 201);
});
