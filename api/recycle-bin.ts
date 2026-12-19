import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, parsePage, readBody, requireMethod } from './_lib/http.js';
import { restoreDeleted } from './_lib/softDelete.js';
import { cleanInt } from './_lib/validation.js';

/** GET /api/recycle-bin — list; POST /api/recycle-bin — restore. Superadmin only. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST'])) return;
  const user = await requireAuth(req, { roles: ['superadmin'] });

  if (req.method === 'GET') {
    const count = await queryOne<{ c: number }>(
      'SELECT COUNT(*) AS c FROM mg_deleted_items WHERE restored_at IS NULL',
    );
    const total = Number(count?.c || 0);
    const perPage = 25;
    const { meta, offset } = parsePage(req.query.page, perPage, total);

    const rows = await query(
      `SELECT d.*, u.full_name AS deleted_by_name
       FROM mg_deleted_items d
       LEFT JOIN mg_users u ON u.user_id = d.deleted_by
       WHERE d.restored_at IS NULL
       ORDER BY d.deleted_at DESC
       LIMIT ? OFFSET ?`,
      [perPage, offset],
    );
    ok(res, { items: rows, meta });
    return;
  }

  // POST — restore item
  const body = readBody(req);
  const deletedId = cleanInt(body.deleted_id);
  if (!deletedId) throw new HttpError(400, 'Invalid request.');

  const restored = await restoreDeleted(deletedId);
  if (!restored) {
    throw new HttpError(404, 'Could not restore item. It may have already been restored.');
  }
  await audit('RESTORE_ITEM', req, user, { deleted_id: deletedId });
  ok(res, { message: 'Item restored successfully.' });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
