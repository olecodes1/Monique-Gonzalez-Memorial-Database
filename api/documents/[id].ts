import { audit } from '../_lib/audit.js';
import { requireAuth } from '../_lib/auth.js';
import { queryOne } from '../_lib/db.js';
import { api, HttpError, ok, requireMethod } from '../_lib/http.js';
import { softDelete } from '../_lib/softDelete.js';
import { positiveId } from '../_lib/validation.js';

/** DELETE /api/documents/:id — soft delete. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['DELETE'])) return;
  const id = positiveId(req.query.id);
  const user = await requireAuth(req, { roles: ['superadmin', 'conference_admin'] });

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
});

export const config = {
  runtime: 'experimental-edge',
} as const;
