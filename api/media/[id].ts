import { audit } from '../_lib/audit.js';
import { requireAuth } from '../_lib/auth.js';
import { queryOne } from '../_lib/db.js';
import { api, HttpError, ok, requireMethod } from '../_lib/http.js';
import { softDelete } from '../_lib/softDelete.js';
import { positiveId } from '../_lib/validation.js';

/** DELETE /api/media/:id — soft delete. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['DELETE'])) return;
  const id = positiveId(req.query.id);
  const user = await requireAuth(req, { roles: ['superadmin', 'conference_admin'] });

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
});

export const config = {
  runtime: 'experimental-edge',
} as const;
