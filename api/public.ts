import { query } from './_lib/db.js';
import { api, ok, requireMethod } from './_lib/http.js';
import { cleanInt } from './_lib/validation.js';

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

/** GET /api/public/rotator — one current condolence slide at a time.
 * GET /api/public — same public API surface, served from one function. */
export default api(async (req, res) => {
    if (!requireMethod(req, res, ['GET']))
        return;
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
