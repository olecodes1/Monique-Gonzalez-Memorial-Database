import { audit } from './_lib/audit.js';
import { execute, query, queryOne } from './_lib/db.js';
import { api, HttpError, ok, parsePage, readBody, requireMethod } from './_lib/http.js';
import {
  assertValid,
  cleanInt,
  cleanString,
  positiveId,
} from './_lib/validation.js';

interface RotatorRow {
  detail_id: number;
  member_id: number;
  name: string;
  surname_name: string;
  date_of_passing: string | null;
  place_of_passing: string | null;
  included_in_service: string;
  tribute_summary: string | null;
  memorial_year: number;
  conference_name: string | null;
}

/** Public API (no sign-in required).
 * GET  /api/public/rotator      — one condolence slide at a time.
 * GET  /api/public?view=memorials — all deceased members.
 * GET  /api/public?view=memorial&id= — one memorial profile with approved condolences.
 * GET  /api/public?view=comfort — approved words of comfort for the rotating section.
 * POST /api/public?view=tribute — submit a condolence (held for review). */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST'])) return;

  const view = cleanString(req.query.view, 20).toLowerCase();

  if (req.method === 'POST') {
    if (view !== 'tribute') throw new HttpError(404, 'Not found.');
    const body = readBody(req);
    const errors: string[] = [];

    const memberId = cleanInt(body.member_id);
    if (!memberId) errors.push('Invalid memorial.');

    const submittedByName = cleanString(body.submitted_by_name, 255);
    if (!submittedByName) errors.push('Your name is required.');

    const rawText = String(body.tribute_text ?? '');
    const tributeText = cleanString(rawText, 1500);
    if (!tributeText) errors.push('Your message is required.');
    if (Array.from(rawText.trim()).length > 1500) {
      errors.push('Your message must not exceed 1500 characters.');
    }
    assertValid(errors);

    const member = await queryOne<{ member_id: number }>(
      `SELECT m.member_id
       FROM mg_members m
       JOIN mg_deceased_details d ON d.member_id = m.member_id
       WHERE m.member_id = ? AND m.deleted_at IS NULL`,
      [memberId],
    );
    if (!member) throw new HttpError(404, 'Memorial not found.');

    const result = await execute(
      `INSERT INTO mg_tributes
        (member_id, submitted_by_name, submitted_by_church, submitted_by_conference,
         relationship, tribute_text, is_approved)
       VALUES (?,?,?,?,?,?,0)`,
      [
        memberId,
        submittedByName,
        cleanString(body.submitted_by_church, 255) || null,
        cleanString(body.submitted_by_conference, 255) || null,
        cleanString(body.relationship, 120) || null,
        tributeText,
      ],
    );
    await audit('ADD_PUBLIC_TRIBUTE', req, null, { member_id: memberId, tribute_id: result.insertId });
    ok(
      res,
      {
        tribute_id: result.insertId,
        message: 'Thank you. Your message has been sent and will appear after review.',
      },
      201,
    );
    return;
  }

  if (view === 'memorials') {
    const search = cleanString(req.query.search, 100);
    const year = cleanInt(req.query.year);
    const confId = cleanInt(req.query.conference_id);

    const where = ['m.deleted_at IS NULL'];
    const params: unknown[] = [];
    if (search) {
      where.push('(m.name LIKE ? OR m.surname_name LIKE ? OR m.church_name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (year) {
      where.push('d.memorial_year = ?');
      params.push(year);
    }
    if (confId) {
      where.push('m.conference_id = ?');
      params.push(confId);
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
    const perPage = 12;
    const { meta, offset } = parsePage(req.query.page, perPage, total);

    const deceased = await query(
      `SELECT m.member_id, m.name, m.surname_name, m.profile_photo_path,
              m.component, m.church_name,
              d.date_of_passing, d.memorial_year, d.included_in_service,
              d.tribute_summary, c.conference_name
       FROM mg_members m
       JOIN mg_deceased_details d ON d.member_id = m.member_id
       LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
       ${whereSQL}
       ORDER BY d.date_of_passing DESC, m.surname_name
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset],
    );

    const yearRows = await query<{ memorial_year: number }>(
      `SELECT DISTINCT d.memorial_year
       FROM mg_deceased_details d
       JOIN mg_members m ON m.member_id = d.member_id
       WHERE m.deleted_at IS NULL AND d.memorial_year IS NOT NULL
       ORDER BY d.memorial_year DESC`,
    );

    const conferences = await query<{ conference_id: number; conference_name: string }>(
      `SELECT DISTINCT c.conference_id, c.conference_name
       FROM mg_conferences c
       JOIN mg_members m ON m.conference_id = c.conference_id
       JOIN mg_deceased_details d ON d.member_id = m.member_id
       WHERE m.deleted_at IS NULL
       ORDER BY c.conference_name`,
    );

    ok(res, {
      deceased,
      years: yearRows.map((r) => Number(r.memorial_year)),
      conferences,
      meta,
    });
    return;
  }

  if (view === 'memorial') {
    const id = positiveId(req.query.id);
    const member = await queryOne<Record<string, unknown>>(
      `SELECT m.member_id, m.name, m.surname_name, m.preferred_name,
              m.dob, m.component, m.joined_ypd, m.church_name, m.area_name,
              m.profile_photo_path, c.conference_name
       FROM mg_members m
       JOIN mg_deceased_details d ON d.member_id = m.member_id
       LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
       WHERE m.member_id = ? AND m.deleted_at IS NULL`,
      [id],
    );
    if (!member) throw new HttpError(404, 'Memorial not found.');

    const deceased = await queryOne<Record<string, unknown>>(
      `SELECT date_of_passing, place_of_passing, date_of_funeral, place_of_funeral,
              officiating_minister, age_at_passing, years_in_ypd, roles_held,
              achievements, tribute_summary, memorial_year, included_in_service
       FROM mg_deceased_details WHERE member_id = ?`,
      [id],
    );

    const tributes = await query(
      `SELECT tribute_id, submitted_by_name, submitted_by_church,
              submitted_by_conference, relationship, tribute_text, created_at
       FROM mg_tributes
       WHERE member_id = ? AND is_approved = 1 AND deleted_at IS NULL
       ORDER BY created_at DESC
       LIMIT 50`,
      [id],
    );

    const media = await query(
      `SELECT media_id, title, media_type, category, caption, file_path, taken_date
       FROM mg_media
       WHERE member_id = ? AND deleted_at IS NULL
       ORDER BY uploaded_at DESC
       LIMIT 60`,
      [id],
    );

    const documents = await query(
      `SELECT document_id, document_type, title, description, file_path
       FROM mg_documents
       WHERE member_id = ? AND deleted_at IS NULL
       ORDER BY uploaded_at DESC
       LIMIT 30`,
      [id],
    );

    ok(res, { member, deceased, tributes, media, documents });
    return;
  }

  if (view === 'comfort') {
    const tributes = await query(
      `SELECT t.tribute_id, t.member_id, t.submitted_by_name, t.submitted_by_church,
              t.submitted_by_conference, t.relationship, t.tribute_text, t.created_at,
              m.name AS member_name, m.surname_name AS member_surname
       FROM mg_tributes t
       JOIN mg_members m ON m.member_id = t.member_id
       JOIN mg_deceased_details d ON d.member_id = m.member_id
       WHERE t.is_approved = 1 AND t.deleted_at IS NULL AND m.deleted_at IS NULL
       ORDER BY t.created_at DESC
       LIMIT 100`,
    );
    ok(res, { messages: tributes });
    return;
  }

  // Default: condolence rotator (one slide at a time).
  const step = cleanInt(req.query.s ?? req.query.step) ?? 0;
  const rows = await query<RotatorRow>(`SELECT
       d.detail_id,
       m.member_id,
       m.name,
       m.surname_name,
       d.date_of_passing,
       d.place_of_passing,
       d.included_in_service,
       d.tribute_summary,
       d.memorial_year,
       c.conference_name
     FROM mg_deceased_details d
     JOIN mg_members m ON m.member_id = d.member_id
     LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
     WHERE m.deleted_at IS NULL
       AND d.memorial_year IS NOT NULL
     ORDER BY d.date_of_passing DESC NULLS LAST, d.memorial_year DESC NULLS LAST, m.surname_name
     LIMIT 150`);
  if (rows.length === 0) {
    ok(res, { slides: [], total: 0, step: 0, index: -1, slide: null });
    return;
  }
  const total = rows.length;
  const index = ((step % total) + total) % total;
  const slide = rows[index] ?? null;
  const slideOut = slide ? {
    detail_id: slide.detail_id,
    member_id: slide.member_id,
    name: slide.name,
    surname_name: slide.surname_name,
    date_of_passing: slide.date_of_passing,
    place_of_passing: slide.place_of_passing,
    included_in_service: slide.included_in_service,
    tribute_summary: slide.tribute_summary,
    memorial_year: slide.memorial_year,
    conference_name: slide.conference_name,
  } : null;
  ok(res, {
    slides: rows,
    total,
    step: index,
    index,
    slide: slideOut,
    current_slide_index: index,
    current_slide: slideOut,
  });
});

export const config = {
  runtime: 'nodejs',
  maxDuration: 10,
} as const;
