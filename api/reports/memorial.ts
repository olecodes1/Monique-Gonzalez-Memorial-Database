import { audit } from '../_lib/audit.js';
import { requireAuth } from '../_lib/auth.js';
import { query } from '../_lib/db.js';
import { api, ok, requireMethod } from '../_lib/http.js';
import { cleanInt, cleanString } from '../_lib/validation.js';

/** GET /api/reports/memorial?year&conference_id&component&status&export=1 */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  const user = await requireAuth(req);

  const year = cleanInt(req.query.year) ?? new Date().getFullYear();
  let confId = cleanInt(req.query.conference_id);
  const component = cleanString(req.query.component, 10);
  const status =
    req.query.status === undefined ? 'Yes' : cleanString(req.query.status, 20);

  if (user.role === 'conference_admin') confId = user.conference_id;

  const where = ['m.deleted_at IS NULL', 'd.memorial_year = ?'];
  const params: unknown[] = [year];
  if (confId) {
    where.push('m.conference_id = ?');
    params.push(confId);
  }
  if (component) {
    where.push('m.component = ?');
    params.push(component);
  }
  if (status) {
    where.push('d.included_in_service = ?');
    params.push(status);
  }

  const records = await query(
    `SELECT m.member_id, m.name, m.surname_name, m.preferred_name,
            m.dob, m.profile_photo_path, m.component, m.church_name,
            d.date_of_passing, d.age_at_passing, d.years_in_ypd,
            d.roles_held, d.achievements, d.tribute_summary,
            d.included_in_service, d.memorial_year,
            c.conference_name
     FROM mg_members m
     JOIN mg_deceased_details d ON d.member_id = m.member_id
     LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
     WHERE ${where.join(' AND ')}
     ORDER BY c.conference_name, m.surname_name, m.name`,
    params,
  );

  const conferences = await query<{ conference_id: number; conference_name: string }>(
    'SELECT conference_id, conference_name FROM mg_conferences ORDER BY conference_name',
  );
  const yearRows = await query<{ memorial_year: number }>(
    'SELECT DISTINCT memorial_year FROM mg_deceased_details WHERE memorial_year IS NOT NULL ORDER BY memorial_year DESC',
  );

  if (req.query.export === '1') {
    await audit('EXPORT_MEMORIAL', req, user, {
      year,
      conference_id: confId,
      count: records.length,
    });
  }

  ok(res, {
    records,
    conferences,
    years: yearRows.map((r) => Number(r.memorial_year)),
    filters: { year, conference_id: confId, component, status },
  });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
