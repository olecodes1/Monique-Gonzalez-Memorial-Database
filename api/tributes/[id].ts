import { audit } from '../_lib/audit.js';
import { requireAuth } from '../_lib/auth.js';
import { execute, queryOne } from '../_lib/db.js';
import { api, HttpError, ok, readBody, requireMethod } from '../_lib/http.js';
import { softDelete } from '../_lib/softDelete.js';
import { cleanString, positiveId } from '../_lib/validation.js';

/** PATCH /api/tributes/:id — approve or reject (superadmin). DELETE — soft delete. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['PATCH', 'DELETE'])) return;
  const id = positiveId(req.query.id);
  const user = await requireAuth(req, { roles: ['superadmin'] });

  const tribute = await queryOne<{ tribute_id: number; member_id: number }>(
    'SELECT tribute_id, member_id FROM mg_tributes WHERE tribute_id = ? AND deleted_at IS NULL',
    [id],
  );
  if (!tribute) throw new HttpError(404, 'Tribute not found.');

  if (req.method === 'PATCH') {
    const body = readBody(req);
    const action = cleanString(body.action, 20);
    if (action === 'approve') {
      await execute('UPDATE mg_tributes SET is_approved = 1 WHERE tribute_id = ?', [id]);
      await audit('APPROVE_TRIBUTE', req, user, { tribute_id: id });
      ok(res, { message: 'Tribute approved and published.', is_approved: true });
      return;
    }
    if (action === 'reject') {
      await softDelete('mg_tributes', id, null, user.user_id);
      await audit('REJECT_TRIBUTE', req, user, { tribute_id: id });
      ok(res, { message: 'Tribute removed.', is_approved: false });
      return;
    }
    throw new HttpError(400, 'Invalid request.');
  }

  await softDelete('mg_tributes', id, null, user.user_id);
  await audit('DELETE_TRIBUTE', req, user, { tribute_id: id });
  ok(res, { message: 'Tribute removed.' });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
