import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, parsePage, readBody, requireMethod } from './_lib/http.js';
import { softDelete } from './_lib/softDelete.js';
import {
  assertValid,
  cleanDate,
  cleanInt,
  cleanString,
  enumOrNull,
  isHttpsUrl,
  positiveId,
} from './_lib/validation.js';

const MEDIA_TYPES = ['image', 'video'] as const;

/** GET /api/media — list; POST /api/media — save metadata after Blob upload.
 * DELETE /api/media/:id — soft delete. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST', 'DELETE'])) return;

  const idMatch = /^\/api\/media\/(\d+)(\/|$|\?)/.exec((req as any).path || (req as any).url || '');
  const idRaw = idMatch ? idMatch[1] : cleanString(req.query.id, 20);
  const id = idRaw ? positiveId(idRaw) : null;

  const user = await requireAuth(req, { allowMustChange: true });

  if (id) {
    if (req.method !== 'DELETE') throw new HttpError(405, 'Method not allowed.');
    const media = await queryOne<{
      media_id: number;
      member_id: number;
      file_path: string;
      conference_id: number | null;
    }>(
      `SELECT med.media_id, med.member_id, med.file_path, m.conference_id
       FROM mg_media med
       JOIN mg_members m ON m.member_id = med.member_id
       WHERE med.media_id = ? AND med.deleted_at IS NULL`,
      [id],
    );
    if (!media) throw new HttpError(404, 'Media not found.');
    if (
      user.role === 'conference_admin' &&
      Number(media.conference_id) !== Number(user.conference_id)
    ) {
      throw new HttpError(403, 'Access denied.');
    }

    await softDelete('mg_media', id, media.file_path, user.user_id);
    await audit('DELETE_MEDIA', req, user, { media_id: id });
    ok(res, { message: 'Media item removed.' });
    return;
  }

  if (req.method === 'GET') {
    const memberId = cleanInt(req.query.member_id);
    const type = cleanString(req.query.type, 10);
    const category = cleanString(req.query.category, 50);

    const where = ['med.deleted_at IS NULL', 'm.deleted_at IS NULL'];
    const params: unknown[] = [];
    if (memberId) {
      where.push('med.member_id = ?');
      params.push(memberId);
    }
    if (type) {
      where.push('med.media_type = ?');
      params.push(type);
    }
    if (category) {
      where.push('med.category = ?');
      params.push(category);
    }
    if (user.role === 'conference_admin') {
      where.push('m.conference_id = ?');
      params.push(user.conference_id);
    }
    const whereSQL = `WHERE ${where.join(' AND ')}`;

    const count = await queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM mg_media med JOIN mg_members m ON m.member_id = med.member_id ${whereSQL}`,
      params,
    );
    const total = Number(count?.c || 0);
    const perPage = 24;
    const { meta, offset } = parsePage(req.query.page, perPage, total);

    const rows = await query(
      `SELECT med.*, m.name, m.surname_name
       FROM mg_media med
       JOIN mg_members m ON m.member_id = med.member_id
       ${whereSQL}
       ORDER BY med.uploaded_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset],
    );

    const categories = await query<{ category: string }>(
      `SELECT DISTINCT category FROM mg_media
       WHERE category IS NOT NULL AND deleted_at IS NULL ORDER BY category`,
    );

    ok(res, { media: rows, categories: categories.map((c) => c.category), meta });
    return;
  }

  // POST — save media metadata (file already uploaded to Vercel Blob)
  if (user.role === 'viewer') throw new HttpError(403, 'Access denied.');
  const body = readBody(req);
  const errors: string[] = [];

  const memberId = cleanInt(body.member_id);
  if (!memberId) errors.push('Invalid member.');
  const title = cleanString(body.title, 255);
  if (!title) errors.push('Title is required.');
  const mediaType = enumOrNull(body.media_type, MEDIA_TYPES);
  if (!mediaType) errors.push('Media type has an invalid value.');
  if (!isHttpsUrl(body.file_path)) errors.push('Please select a file to upload.');

  assertValid(errors);

  const member = await queryOne<{ member_id: number; conference_id: number | null }>(
    'SELECT member_id, conference_id FROM mg_members WHERE member_id = ? AND deleted_at IS NULL',
    [memberId],
  );
  if (!member) throw new HttpError(404, 'Member not found.');
  if (
    user.role === 'conference_admin' &&
    Number(member.conference_id) !== Number(user.conference_id)
  ) {
    throw new HttpError(403, 'Access denied.');
  }

  const takenDateRaw = body.taken_date;
  const takenDate = cleanDate(takenDateRaw);

  const result = await execute(
    `INSERT INTO mg_media
      (member_id, title, media_type, category, caption, file_path, file_size_bytes, taken_date, uploaded_by)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      memberId,
      title,
      mediaType,
      cleanString(body.category, 120) || null,
      cleanString(body.caption, 500) || null,
      String(body.file_path),
      cleanInt(body.file_size_bytes),
      takenDate,
      user.user_id,
    ],
  );

  await audit('ADD_MEDIA', req, user, { member_id: memberId, type: mediaType });
  ok(res, { media_id: result.insertId }, 201);
});

export const config = {
  runtime: 'nodejs',
} as const;
