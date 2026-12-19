import { audit } from '../_lib/audit.js';
import { requireAuth } from '../_lib/auth.js';
import { execute, queryOne } from '../_lib/db.js';
import { api, HttpError, ok, readBody, requireMethod } from '../_lib/http.js';
import { softDelete } from '../_lib/softDelete.js';
import {
  assertValid,
  cleanDate,
  cleanEmail,
  cleanInt,
  cleanString,
  enumOrNull,
  isHttpsUrl,
  positiveId,
} from '../_lib/validation.js';

const GENDERS = ['M', 'F', 'Other'] as const;
const COMPONENTS = ['MB', 'AS', 'Y', 'YA'] as const;
const STATUSES = ['Active', 'Inactive', 'Deceased', 'Unknown'] as const;
const YES_NO = ['Yes', 'No'] as const;

interface MemberRow {
  member_id: number;
  conference_id: number | null;
  current_status: string;
  profile_photo_path: string | null;
  [key: string]: unknown;
}

/** GET / PATCH / DELETE /api/members/:id */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'PATCH', 'DELETE'])) return;
  const id = positiveId(req.query.id);
  const user = await requireAuth(req);

  const existing = await queryOne<MemberRow>(
    'SELECT * FROM mg_members WHERE member_id = ? AND deleted_at IS NULL',
    [id],
  );
  if (!existing) throw new HttpError(404, 'Member not found.');

  if (
    user.role === 'conference_admin' &&
    Number(existing.conference_id) !== Number(user.conference_id)
  ) {
    throw new HttpError(403, 'Access denied.');
  }

  if (req.method === 'GET') {
    const deceased = await queryOne<Record<string, unknown>>(
      'SELECT * FROM mg_deceased_details WHERE member_id = ?',
      [id],
    );
    const conference = existing.conference_id
      ? await queryOne<{ conference_name: string }>(
          'SELECT conference_name FROM mg_conferences WHERE conference_id = ?',
          [existing.conference_id],
        )
      : null;
    ok(res, {
      member: { ...existing, conference_name: conference?.conference_name ?? null },
      deceased,
    });
    return;
  }

  if (req.method === 'DELETE') {
    if (user.role !== 'superadmin') throw new HttpError(403, 'Access denied.');
    await softDelete('mg_members', id, null, user.user_id);
    await audit('DELETE_MEMBER', req, user, {
      member_id: id,
      name: `${existing.name ?? ''} ${existing.surname_name ?? ''}`.trim(),
    });
    ok(res, { message: 'Member moved to recycle bin.' });
    return;
  }

  // PATCH — update member
  if (user.role === 'viewer') throw new HttpError(403, 'Access denied.');
  const body = readBody(req);
  const errors: string[] = [];

  const name = cleanString(body.name, 120);
  const surnameName = cleanString(body.surname_name, 120);
  if (!name) errors.push('First name is required.');
  if (!surnameName) errors.push('Surname is required.');

  const genderRaw = body.gender;
  const gender = enumOrNull(genderRaw, GENDERS);
  if (genderRaw && !gender) errors.push('Gender has an invalid value.');
  const componentRaw = body.component;
  const component = enumOrNull(componentRaw, COMPONENTS);
  if (componentRaw && !component) errors.push('Component has an invalid value.');
  const currentStatus = enumOrNull(body.current_status, STATUSES) ?? 'Active';
  const robbed = enumOrNull(body.robbed, YES_NO) ?? 'No';
  const joinedYpdRaw = body.joined_ypd;
  const joinedYpd = enumOrNull(joinedYpdRaw, YES_NO);
  if (joinedYpdRaw && !joinedYpd) errors.push('Joined YPD has an invalid value.');
  const fullChurchRaw = body.full_member_of_church;
  const fullChurch = enumOrNull(fullChurchRaw, YES_NO);
  if (fullChurchRaw && !fullChurch) errors.push('Full church member has an invalid value.');

  const dobRaw = body.dob;
  const dob = cleanDate(dobRaw);
  if (dobRaw && !dob) errors.push('Date of birth must be a valid date (YYYY-MM-DD).');

  const conferenceId =
    user.role === 'conference_admin' ? user.conference_id : cleanInt(body.conference_id);

  let profilePhotoPath = existing.profile_photo_path;
  const photo = body.profile_photo_path;
  if (photo && isHttpsUrl(photo)) profilePhotoPath = String(photo);
  else if (photo && photo !== existing.profile_photo_path) errors.push('Profile photo must be a valid uploaded file.');

  assertValid(errors);

  await execute(
    `UPDATE mg_members SET
       member_no=?, conference_id=?, church_name=?, area_name=?,
       name=?, surname_name=?, preferred_name=?, gender=?, dob=?,
       contact=?, email=?, component=?, joined_ypd=?, full_member_of_church=?,
       robbed=?, year_robbed=?, current_status=?, profile_photo_path=?, notes=?
     WHERE member_id=?`,
    [
      cleanString(body.member_no, 30) || null,
      conferenceId,
      cleanString(body.church_name, 255) || null,
      cleanString(body.area_name, 255) || null,
      name,
      surnameName,
      cleanString(body.preferred_name, 120) || null,
      gender,
      dob,
      cleanString(body.contact, 30) || null,
      cleanEmail(body.email),
      component,
      joinedYpd,
      fullChurch,
      robbed,
      cleanInt(body.year_robbed),
      currentStatus,
      profilePhotoPath,
      cleanString(body.notes, 2000) || null,
      id,
    ],
  );

  await audit('UPDATE_MEMBER', req, user, { member_id: id });

  const deceased = await queryOne<{ detail_id: number }>(
    'SELECT detail_id FROM mg_deceased_details WHERE member_id = ?',
    [id],
  );

  ok(res, {
    member_id: id,
    current_status: currentStatus,
    has_deceased: Boolean(deceased),
  });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
