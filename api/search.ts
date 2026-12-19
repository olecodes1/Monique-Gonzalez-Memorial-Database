import { requireAuth } from './_lib/auth.js';
import { query } from './_lib/db.js';
import { api, ok, requireMethod } from './_lib/http.js';
import { cleanString } from './_lib/validation.js';

/** GET /api/search?q= — members, approved tributes (viewers), documents. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  const user = await requireAuth(req);
  const q = cleanString(req.query.q, 100);

  if (Array.from(q).length < 2) {
    ok(res, { q, members: [], tributes: [], documents: [] });
    return;
  }
  const like = `%${q}%`;

  const memberWhere = [
    'm.deleted_at IS NULL',
    '(m.current_status = \'Deceased\' OR EXISTS (SELECT 1 FROM mg_deceased_details dd WHERE dd.member_id = m.member_id))',
  ];
  const memberParams: unknown[] = [like, like, like, like, like];
  if (user.role === 'conference_admin') {
    memberWhere.push('m.conference_id = ?');
    memberParams.push(user.conference_id);
  }
  const members = await query(
    `SELECT m.member_id, m.name, m.surname_name, m.current_status,
            m.church_name, m.profile_photo_path, c.conference_name
     FROM mg_members m
     LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
     WHERE ${memberWhere.join(' AND ')}
       AND (m.name LIKE ? OR m.surname_name LIKE ? OR m.member_no LIKE ?
            OR m.church_name LIKE ? OR m.preferred_name LIKE ?)
     ORDER BY m.surname_name, m.name
     LIMIT 20`,
    memberParams,
  );

  const tributeWhere = ['t.deleted_at IS NULL'];
  if (user.role === 'viewer') tributeWhere.push('t.is_approved = 1');
  const tributes = await query(
    `SELECT t.tribute_id, t.tribute_text, t.submitted_by_name, t.member_id,
            m.name AS member_name, m.surname_name AS member_surname
     FROM mg_tributes t
     JOIN mg_members m ON m.member_id = t.member_id
     WHERE ${tributeWhere.join(' AND ')}
       AND (t.tribute_text LIKE ? OR t.submitted_by_name LIKE ?)
     ORDER BY t.created_at DESC
     LIMIT 10`,
    [like, like],
  );

  const documents = await query(
    `SELECT d.document_id, d.title, d.document_type, d.member_id,
            m.name AS member_name, m.surname_name AS member_surname
     FROM mg_documents d
     JOIN mg_members m ON m.member_id = d.member_id
     WHERE d.deleted_at IS NULL
       AND (d.title LIKE ? OR d.description LIKE ?)
     ORDER BY d.uploaded_at DESC
     LIMIT 10`,
    [like, like],
  );

  ok(res, { q, members, tributes, documents });
});

export const config = {
  runtime: 'nodejs',
} as const;
