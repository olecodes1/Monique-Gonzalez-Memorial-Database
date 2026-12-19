import { audit } from '../_lib/audit.js';
import { requireAuth } from '../_lib/auth.js';
import { execute, query, queryOne } from '../_lib/db.js';
import { api, HttpError, ok, parsePage, readBody, requireMethod, toInt } from '../_lib/http.js';
import {
  assertValid,
  cleanDate,
  cleanEmail,
  cleanInt,
  cleanString,
  enumOrNull,
  isHttpsUrl,
} from '../_lib/validation.js';

const GENDERS = ['M', 'F', 'Other'] as const;
const COMPONENTS = ['MB', 'AS', 'Y', 'YA'] as const;
const STATUSES = ['Active', 'Inactive', 'Deceased', 'Unknown'] as const;
const YES_NO = ['Yes', 'No'] as const;

/** GET /api/members — list with filters; POST /api/members — create. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET', 'POST'])) return;
  const user = await requireAuth(req, { roles: ['superadmin', 'conference_admin', 'viewer'] });

  if (req.method === 'GET') {
    const search = cleanString(req.query.search, 100);
    let confId = cleanInt(req.query.conference_id);
    const status = cleanString(req.query.status, 20);
    const component = cleanString(req.query.component, 10);
    if (user.role === 'conference_admin') confId = user.conference_id;

    const where = ['m.deleted_at IS NULL'];
    const params: unknown[] = [];

    if (search) {
      where.push('(m.name LIKE ? OR m.surname_name LIKE ? OR m.member_no LIKE ? OR m.church_name LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    if (confId) {
      where.push('m.conference_id = ?');
      params.push(confId);
    }
    if (status) {
      where.push('m.current_status = ?');
      params.push(status);
    }
    if (component) {
      where.push('m.component = ?');
      params.push(component);
    }
    const whereSQL = `WHERE ${where.join(' AND ')}`;

    const count = await queryOne<{ c: number }>(`SELECT COUNT(*) AS c FROM mg_members m ${whereSQL}`, params);
    const total = Number(count?.c || 0);
    const perPage = 25;
    const { meta, offset } = parsePage(req.query.page, perPage, total);

    const rows = await query(
      `SELECT m.*, c.conference_name
       FROM mg_members m
       LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
       ${whereSQL}
       ORDER BY m.surname_name, m.name
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset],
    );
    ok(res, { members: rows, meta });
    return;
  }

  // POST — create member (superadmin / conference_admin)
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

  let conferenceId = cleanInt(body.conference_id);
  if (user.role === 'conference_admin') conferenceId = user.conference_id;

  const photo = body.profile_photo_path;
  let profilePhotoPath: string | null = null;
  if (photo && isHttpsUrl(photo)) profilePhotoPath = String(photo);
  else if (photo) errors.push('Profile photo must be a valid uploaded file.');

  assertValid(errors);

  const result = await execute(
    `INSERT INTO mg_members
      (member_no, conference_id, church_name, area_name,
       name, surname_name, preferred_name, gender, dob,
       contact, email, component, joined_ypd, full_member_of_church,
       robbed, year_robbed, current_status, profile_photo_path, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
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
    ],
  );

  const memberId = result.insertId;
  await audit('ADD_MEMBER', req, user, { member_id: memberId, name: `${name} ${surnameName}` });
  ok(res, { member_id: memberId, current_status: currentStatus, has_deceased: false }, 201);
});

export const config = {
  runtime: 'experimental-edge',
} as const;
