import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, readBody, requireMethod } from './_lib/http.js';
import { softDelete } from './_lib/softDelete.js';
import {
  assertValid,
  cleanInt,
  cleanString,
  enumOrNull,
  isHttpsUrl,
  positiveId,
} from './_lib/validation.js';

const DOC_TYPES = [
  'funeral_programme',
  'order_of_service',
  'obituary',
  'tribute_booklet',
  'other',
] as const;

/** GET /api/documents?member_id= — list; POST /api/documents — save metadata after Blob upload.
 * DELETE /api/documents/:id — soft delete. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST', 'DELETE'])) return;

  const idMatch = /^\/api\/documents\/(\d+)(\/|$|\?)/.exec((req as any).path || (req as any).url || '');
  const idRaw = idMatch ? idMatch[1] : cleanString(req.query.id, 20);
  const id = idRaw ? positiveId(idRaw) : null;

  const user = await requireAuth(req, { allowMustChange: true });

  if (id) {
    if (req.method !== 'DELETE') throw new HttpError(405, 'Method not allowed.');
    const doc = await queryOne<{
      document_id: number;
      member_id: number;
      file_path: string;
      conference_id: number | null;
    }>(
      `SELECT d.document_id, d.member_id, d.file_path, m.conference_id
       FROM mg_documents d
       JOIN mg_members m ON m.member_id = d.member_id
       WHERE d.document_id = ? AND d.deleted_at IS NULL`,
      [id],
    );
    if (!doc) throw new HttpError(404, 'Document not found.');
    if (
      user.role === 'conference_admin' &&
      Number(doc.conference_id) !== Number(user.conference_id)
    ) {
      throw new HttpError(403, 'Access denied.');
    }

    await softDelete('mg_documents', id, doc.file_path, user.user_id);
    await audit('DELETE_DOCUMENT', req, user, { document_id: id });
    ok(res, { message: 'Document removed.' });
    return;
  }

  if (req.method === 'GET') {
    const memberId = cleanInt(req.query.member_id);
    const where = ['d.deleted_at IS NULL', 'm.deleted_at IS NULL'];
    const params: unknown[] = [];
    if (memberId) {
      where.push('d.member_id = ?');
      params.push(memberId);
    }
    if (user.role === 'conference_admin') {
      where.push('m.conference_id = ?');
      params.push(user.conference_id);
    }
    const rows = await query(
      `SELECT d.*, m.name AS member_name, m.surname_name AS member_surname
       FROM mg_documents d
       JOIN mg_members m ON m.member_id = d.member_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.uploaded_at DESC
       LIMIT 200`,
      params,
    );
    ok(res, { documents: rows });
    return;
  }

  // POST
  if (user.role === 'viewer') throw new HttpError(403, 'Access denied.');
  const body = readBody(req);
  const errors: string[] = [];

  const memberId = cleanInt(body.member_id);
  if (!memberId) errors.push('Invalid member.');
  const title = cleanString(body.title, 255);
  if (!title) errors.push('Document title is required.');
  const docType = enumOrNull(body.document_type, DOC_TYPES);
  if (!docType) errors.push('Document type has an invalid value.');
  if (!isHttpsUrl(body.file_path)) errors.push('Please select a PDF file to upload.');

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

  const result = await execute(
    `INSERT INTO mg_documents
      (member_id, document_type, title, description, file_path, file_size_bytes, uploaded_by)
     VALUES (?,?,?,?,?,?,?)`,
    [
      memberId,
      docType,
      title,
      cleanString(body.description, 500) || null,
      String(body.file_path),
      cleanInt(body.file_size_bytes),
      user.user_id,
    ],
  );

  await audit('ADD_DOCUMENT', req, user, { member_id: memberId, type: docType });
  ok(res, { document_id: result.insertId }, 201);
});

export const config = {
  runtime: 'nodejs',
} as const;
