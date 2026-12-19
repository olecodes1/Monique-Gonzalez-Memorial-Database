import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, parsePage, readBody, requireMethod, toInt } from './_lib/http.js';
import { softDelete } from './_lib/softDelete.js';
import { assertValid, cleanInt, cleanString, positiveId } from './_lib/validation.js';

/** GET /api/tributes — list; POST /api/tributes — submit tribute.
 * PATCH /api/tributes/:id — approve or reject (superadmin). DELETE — soft delete. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST', 'PATCH', 'DELETE'])) return;

  const idMatch = /^\/api\/tributes\/(\d+)(\/|$|\?)/.exec((req as any).path || (req as any).url || '');
  const idRaw = idMatch ? idMatch[1] : cleanString(req.query.id, 20);
  const id = idRaw ? positiveId(idRaw) : null;

  const user = await requireAuth(req, { allowMustChange: true });

  if (id) {
    if (req.method !== 'PATCH' && req.method !== 'DELETE') {
      throw new HttpError(405, 'Method not allowed.');
    }
    const tribute = await queryOne<{ tribute_id: number; member_id: number }>(
      'SELECT tribute_id, member_id FROM mg_tributes WHERE tribute_id = ? AND deleted_at IS NULL',
      [id],
    );
    if (!tribute) throw new HttpError(404, 'Tribute not found.');

    if (req.method === 'PATCH' || req.method === 'DELETE') {
      if (user.role !== 'superadmin') throw new HttpError(403, 'Access denied.');
    }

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
    return;
  }

  if (req.method === 'GET') {
    const memberId = cleanInt(req.query.member_id);
    const approvedRaw = req.query.approved;
    const approved = Array.isArray(approvedRaw) ? approvedRaw[0] : approvedRaw;

    const where = ['t.deleted_at IS NULL', 'm.deleted_at IS NULL'];
    const params: unknown[] = [];
    if (memberId) {
      where.push('t.member_id = ?');
      params.push(memberId);
    }
    if (approved === '1' || approved === '0') {
      where.push('t.is_approved = ?');
      params.push(Number(approved));
    }
    if (user.role === 'viewer') {
      where.push('t.is_approved = 1');
    }
    if (user.role === 'conference_admin') {
      where.push('m.conference_id = ?');
      params.push(user.conference_id);
    }
    const whereSQL = `WHERE ${where.join(' AND ')}`;

    const count = await queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM mg_tributes t JOIN mg_members m ON m.member_id = t.member_id ${whereSQL}`,
      params,
    );
    const total = Number(count?.c || 0);
    const perPage = memberId ? toInt(req.query.per_page, 100, 1, 100) : 20;
    const { meta, offset } = parsePage(req.query.page, perPage, total);

    const rows = await query(
      `SELECT t.*, m.name AS member_name, m.surname_name AS member_surname,
              m.profile_photo_path
       FROM mg_tributes t
       JOIN mg_members m ON m.member_id = t.member_id
       ${whereSQL}
       ORDER BY t.is_approved ASC, t.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset],
    );

    const pending = await queryOne<{ c: number }>(
      'SELECT COUNT(*) AS c FROM mg_tributes WHERE is_approved=0 AND deleted_at IS NULL',
    );

    ok(res, { tributes: rows, pendingCount: Number(pending?.c || 0), meta });
    return;
  }

  // POST — any signed-in user may submit a tribute
  const body = readBody(req);
  const errors: string[] = [];

  const memberId = cleanInt(body.member_id);
  if (!memberId) errors.push('Invalid member.');
  const submittedByName = cleanString(body.submitted_by_name, 255);
  if (!submittedByName) errors.push('Your name is required.');
  const tributeText = cleanString(body.tribute_text, 3000);
  if (!tributeText) errors.push('Tribute text is required.');
  if (Array.from(String(body.tribute_text ?? '')).length > 3000) {
    errors.push('Tribute text must not exceed 3000 characters.');
  }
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

  const isApproved = user.role === 'superadmin' ? 1 : 0;

  const result = await execute(
    `INSERT INTO mg_tributes
      (member_id, submitted_by_name, submitted_by_church, submitted_by_conference,
       relationship, tribute_text, is_approved)
     VALUES (?,?,?,?,?,?,?)`,
    [
      memberId,
      submittedByName,
      cleanString(body.submitted_by_church, 255) || null,
      cleanString(body.submitted_by_conference, 255) || null,
      cleanString(body.relationship, 120) || null,
      tributeText,
      isApproved,
    ],
  );

  await audit('ADD_TRIBUTE', req, user, { member_id: memberId });
  ok(
    res,
    {
      tribute_id: result.insertId,
      is_approved: Boolean(isApproved),
      message: isApproved
        ? 'Tribute added and published.'
        : 'Thank you. Your tribute has been submitted and will appear after review.',
    },
    201,
  );
});

export const config = {
  runtime: 'nodejs',
} as const;
