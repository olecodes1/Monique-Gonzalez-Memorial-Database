import { audit } from '../../_lib/audit.js';
import { requireAuth } from '../../_lib/auth.js';
import { execute, queryOne } from '../../_lib/db.js';
import { api, HttpError, ok, readBody, requireMethod } from '../../_lib/http.js';
import {
  assertValid,
  cleanDate,
  cleanInt,
  cleanString,
  enumOrNull,
  positiveId,
} from '../../_lib/validation.js';

const SERVICE_STATUS = ['Yes', 'No', 'Pending'] as const;

/** PUT /api/members/:id/deceased — create or update deceased details. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['PUT'])) return;
  const id = positiveId(req.query.id);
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
});

export const config = {
  runtime: 'experimental-edge',
} as const;
