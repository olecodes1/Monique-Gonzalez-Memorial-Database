import { requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';
import { api, ok, parsePage, requireMethod } from './_lib/http.js';
import { cleanInt, cleanString } from './_lib/validation.js';

/** GET /api/deceased — deceased member list with filters (mirrors views/deceased.php). */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  const user = await requireAuth(req);

  const search = cleanString(req.query.search, 100);
  let confId = cleanInt(req.query.conference_id);
  const year = cleanInt(req.query.year);
  const status = cleanString(req.query.status, 20);
  const component = cleanString(req.query.component, 10);
  if (user.role === 'conference_admin') confId = user.conference_id;

  const where = ['m.deleted_at IS NULL', "m.current_status = 'Deceased'"];
  const params: unknown[] = [];

  if (search) {
    where.push('(m.name LIKE ? OR m.surname_name LIKE ? OR m.church_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (confId) {
    where.push('m.conference_id = ?');
    params.push(confId);
  }
  if (year) {
    where.push('d.memorial_year = ?');
    params.push(year);
  }
  if (status) {
    where.push('d.included_in_service = ?');
    params.push(status);
  }
  if (component) {
    where.push('m.component = ?');
    params.push(component);
  }
  const whereSQL = `WHERE ${where.join(' AND ')}`;

  const count = await queryOne<{ c: number }>(
    `SELECT COUNT(*) AS c
     FROM mg_members m
     JOIN mg_deceased_details d ON d.member_id = m.member_id
     ${whereSQL}`,
    params,
  );
  const total = Number(count?.c || 0);
  const perPage = 24;
  const { meta, offset } = parsePage(req.query.page, perPage, total);

  const deceased = await query(
    `SELECT m.member_id, m.name, m.surname_name, m.profile_photo_path,
            m.component, m.church_name,
            d.date_of_passing, d.memorial_year, d.included_in_service,
            d.tribute_summary,
            c.conference_name
     FROM mg_members m
     JOIN mg_deceased_details d ON d.member_id = m.member_id
     LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
     ${whereSQL}
     ORDER BY d.date_of_passing DESC, m.surname_name
     LIMIT ? OFFSET ?`,
    [...params, perPage, offset],
  );

  const yearRows = await query<{ memorial_year: number }>(
    'SELECT DISTINCT memorial_year FROM mg_deceased_details WHERE memorial_year IS NOT NULL ORDER BY memorial_year DESC',
  );

  ok(res, { deceased, years: yearRows.map((r) => Number(r.memorial_year)), meta });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
