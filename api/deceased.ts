import { audit } from './_lib/audit.js';
import { requireAuth } from './_lib/auth.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, parsePage, readBody, requireMethod } from './_lib/http.js';
import {
  assertValid,
  cleanDate,
  cleanInt,
  cleanString,
  enumOrNull,
  positiveId,
} from './_lib/validation.js';

const SERVICE_STATUS = ['Yes', 'No', 'Pending'] as const;

/** GET /api/deceased — deceased member list with filters.
 * PUT /api/deceased?id= — create or update deceased details.
 * GET /api/deceased?view=report — memorial report (export=1 audits). */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'PUT'])) return;

  if (req.method === 'PUT') {
    const idMatch = /^\/api\/members\/(\d+)\/deceased/.exec((req as any).path || (req as any).url || '');
    const id = positiveId(req.query.id ?? idMatch?.[1]);
    const user = await requireAuth(req, { roles: ['superadmin', 'conference_admin'] });

    const member = await queryOne<{ member_id: number; conference_id: number | null }>(
      'SELECT member_id, conference_id FROM mg_members WHERE member_id = ? AND deleted_at IS NULL',
      [id],
    );
    if (!member) throw new HttpError(404, 'Member not found.');
    if (
      user.role === 'conference_admin' &&
      Number(member.conference_id) !== Number(user.conference_id)
    ) {
      throw new HttpError(403, 'Access denied.');
    }

    const body = readBody(req);
    const errors: string[] = [];

    const dateOfPassing = cleanDate(body.date_of_passing);
    if (!dateOfPassing) errors.push('Date of Passing must be a valid date (YYYY-MM-DD).');

    const dateOfFuneralRaw = body.date_of_funeral;
    const dateOfFuneral = cleanDate(dateOfFuneralRaw);
    if (dateOfFuneralRaw && !dateOfFuneral) errors.push('Date of Funeral must be a valid date (YYYY-MM-DD).');

    const includedRaw = body.included_in_service ?? 'Pending';
    let includedInService = enumOrNull(includedRaw, SERVICE_STATUS);
    if (!includedInService) errors.push('Service status has an invalid value.');
    // Only superadmin can set Yes / No
    if (user.role !== 'superadmin' || !includedInService) includedInService = 'Pending';

    assertValid(errors);

    const memorialYear =
      cleanInt(body.memorial_year) ?? new Date().getFullYear();

    const values = [
      dateOfPassing,
      cleanString(body.place_of_passing, 255) || null,
      cleanString(body.cause_of_passing, 255) || null,
      dateOfFuneral,
      cleanString(body.place_of_funeral, 255) || null,
      cleanString(body.officiating_minister, 255) || null,
      cleanInt(body.age_at_passing),
      cleanInt(body.years_in_ypd),
      cleanString(body.roles_held, 5000) || null,
      cleanString(body.achievements, 5000) || null,
      cleanString(body.tribute_summary, 5000) || null,
      memorialYear,
      includedInService,
    ];

    const existingRow = await queryOne<{ detail_id: number }>(
      'SELECT detail_id FROM mg_deceased_details WHERE member_id = ?',
      [id],
    );

    if (existingRow) {
      await execute(
        `UPDATE mg_deceased_details SET
           date_of_passing=?, place_of_passing=?, cause_of_passing=?,
           date_of_funeral=?, place_of_funeral=?, officiating_minister=?,
           age_at_passing=?, years_in_ypd=?, roles_held=?, achievements=?,
           tribute_summary=?, memorial_year=?, included_in_service=?
         WHERE member_id=?`,
        [...values, id],
      );
      await audit('UPDATE_DECEASED', req, user, { member_id: id });
    } else {
      await execute(
        `INSERT INTO mg_deceased_details
          (date_of_passing, place_of_passing, cause_of_passing,
           date_of_funeral, place_of_funeral, officiating_minister,
           age_at_passing, years_in_ypd, roles_held, achievements,
           tribute_summary, memorial_year, included_in_service, member_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [...values, id],
      );
      await audit('MARK_DECEASED', req, user, { member_id: id });
    }

    await execute("UPDATE mg_members SET current_status='Deceased' WHERE member_id=?", [id]);

    ok(res, {
      member_id: id,
      updated: Boolean(existingRow),
      included_in_service: includedInService,
    });
    return;
  }

  const user = await requireAuth(req);

  if (req.query.view === 'report') {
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
    return;
  }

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
  runtime: 'nodejs',
} as const;
