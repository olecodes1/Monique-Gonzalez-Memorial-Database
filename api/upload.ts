import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import bcrypt from 'bcryptjs';
import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, json, ok, readBody, requireMethod } from './_lib/http.js';
import {
  assertValid,
  cleanEmail,
  cleanInt,
  cleanString,
  enumOrNull,
} from './_lib/validation.js';
import { isUploadKind, UPLOAD_GROUPS } from './_lib/storage.js';

const ROLES = ['superadmin', 'conference_admin', 'viewer'] as const;

function isBlobRequest(req: { body?: unknown }): boolean {
  const body = req.body;
  if (!body || typeof body !== 'object') return false;
  const type = (body as { type?: unknown }).type;
  return typeof type === 'string' && type.startsWith('blob.');
}

/** POST /api/upload — Vercel Blob client-upload token + completion callback.
 * GET /api/users — list users. POST /api/users — create admin user. */
export default api(async (req, res) => {
  if (req.method === 'POST' && isBlobRequest(req)) {
    const body = req.body as HandleUploadBody;
    const result = await handleUpload({
      body,
      request: req as unknown as Request,
      token: process.env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        let kind = 'media';
        try {
          const parsed = JSON.parse(clientPayload || '{}') as { kind?: unknown };
          if (isUploadKind(parsed.kind)) kind = parsed.kind;
        } catch {
          throw new HttpError(400, 'Invalid upload request.');
        }

        const user = await requireAuth(req, { roles: ['superadmin', 'conference_admin'] });
        const group = UPLOAD_GROUPS[kind as keyof typeof UPLOAD_GROUPS];

        return {
          allowedContentTypes: [...group.mime],
          maximumSizeInBytes: group.maxBytes,
          addRandomSuffix: true,
          allowOverwrite: false,
          tokenPayload: JSON.stringify({ userId: user.user_id, kind }),
        };
      },
      onUploadCompleted: async () => {
        // Metadata is saved by the follow-up API call (members/media/documents).
      },
    });

    json(res, 200, result);
    return;
  }

  if (!requireMethod(req, res, ['GET', 'POST'])) return;

  if (req.method === 'GET') {
    const user = await requireAuth(req, { roles: ['superadmin'], allowMustChange: true });
    const rows = await query<{
      user_id: number;
      username: string;
      role: string;
      full_name: string | null;
      email: string | null;
      conference_id: number | null;
      must_change_password: number | boolean;
      created_at: string;
    }>(
      `SELECT user_id, username, role, full_name, email, conference_id, must_change_password, created_at
       FROM mg_users
       ORDER BY created_at DESC`,
    );
    ok(res, {
      users: rows.map((r) => ({
        user_id: r.user_id,
        username: r.username,
        role: r.role,
        full_name: r.full_name,
        email: r.email,
        conference_id: r.conference_id,
        must_change_password: Boolean(r.must_change_password),
        created_at: r.created_at,
      })),
    });
    return;
  }

  const currentUser = await requireAuth(req, { roles: ['superadmin'], allowMustChange: true });
  const body = readBody(req);
  const errors: string[] = [];

  const username = cleanString(body.username, 80);
  if (!username) errors.push('Username is required.');
  const existingUsername = await queryOne<{ user_id: number }>(
    'SELECT user_id FROM mg_users WHERE username = ?',
    [username],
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
    [username, passwordHash, role, fullName, email, conferenceIdValue],
  );

  await audit('ADD_USER', req, currentUser, {
    user_id: result.insertId,
    username,
    role,
  });

  ok(
    res,
    {
      user_id: result.insertId,
      username,
      role,
      must_change_password: true,
    },
    201,
  );
});

export const config = {
  runtime: 'nodejs',
} as const;
