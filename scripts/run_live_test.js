import {Pool, types as pgTypes} from 'pg';
import bcrypt from 'bcryptjs';

const url = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_fDeaY17MmVnb@ep-dawn-frog-bmj4nio2-pooler.c-18.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({connectionString: url, max: 1, connectionTimeoutMillis: 8000});

pgTypes.setTypeParser(1184, (val) => val);

async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}

async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

async function execute(sql, params = []) {
  const result = await pool.query(sql, params);
  const id =
    Number(result.rows[0]?.user_id ?? 0) ||
    Number(result.rows[0]?.member_id ?? 0) ||
    Number(result.rows[0]?.session_id ?? 0) ||
    Number(result.rows[0]?.insert_id ?? 0) ||
    Number(result.rows[0]?.id ?? 0);
  return {insertId: id};
}

async function createUser(username) {
  const passwordHash = await bcrypt.hash('Test@1234', 12);
  const user = await execute(
    `INSERT INTO mg.users (username, password_hash, role, email, must_change_password)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING user_id`,
    [username, passwordHash, 'superadmin', 'test@mg.local', 0]
  );
  return user.insertId;
}

async function createSession(userId) {
  const sessionToken = 'test-session-' + Math.random().toString(36).slice(2);
  const hashedToken = Buffer.from(sessionToken, 'utf8').toString('hex');
  await execute(
    `INSERT INTO mg.sessions (session_id, user_id, last_seen_at, expires_at, ip, user_agent)
     VALUES ($1, $2, NOW(), NOW() + interval '2 hours', $3, $4)
     RETURNING session_id`,
    [hashedToken, userId, '127.0.0.1', 'test-agent']
  );
  return {hashedToken};
}

async function cleanup(userId, hashedToken, memberId) {
  await pool.query('DELETE FROM mg.tributes WHERE member_id = $1', [memberId ?? -1]);
  await pool.query('DELETE FROM mg.deceased_details WHERE member_id = $1', [memberId ?? -1]);
  await pool.query('DELETE FROM mg.members WHERE member_id = $1', [memberId ?? -1]);
  await pool.query('DELETE FROM mg.sessions WHERE session_id = $1', [hashedToken ?? 'unused']);
  await pool.query('DELETE FROM mg.users WHERE user_id = $1', [userId ?? -1]);
}

async function main() {
  console.log('START');

  const userId = await createUser('test-full');
  console.log('CREATED_USER_ID:', userId);

  const {hashedToken} = await createSession(userId);

  const memberResult = await execute(
    `INSERT INTO mg.members (name, surname_name, current_status, created_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING member_id`,
    ['Test', 'Member', 'Active']
  );
  const memberId = memberResult.insertId;
  console.log('CREATED_MEMBER_ID:', memberId);

  const livingMembers = await query(
    `SELECT member_id, name, surname_name, current_status FROM mg.members WHERE current_status = 'Active'`
  );
  console.log('LIVING_MEMBER_COUNT:', livingMembers.length);

  const session = await queryOne(
    `SELECT user_id FROM mg.sessions WHERE session_id = $1 AND expires_at > NOW()`,
    [hashedToken]
  );
  console.log('SESSION_USER_ID:', session?.user_id ?? null);

  const foundUser = await queryOne(
    `SELECT user_id, username, role, must_change_password FROM mg.users WHERE user_id = $1`,
    [userId]
  );
  console.log('FOUND_USER:', JSON.stringify(foundUser));

  const memberRow = await queryOne(
    `SELECT member_id, name, surname_name, current_status FROM mg.members WHERE member_id = $1`,
    [memberId]
  );
  console.log('MEMBER_ROW:', JSON.stringify(memberRow));

  await execute(
    `INSERT INTO mg.deceased_details (member_id, date_of_passing, place_of_passing, memorial_year, included_in_service)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING detail_id`,
    [memberId, '2026-01-01', 'Test', 2026, 'Pending']
  );

  const deceasedRow = await queryOne(
    `SELECT detail_id, member_id, included_in_service FROM mg.deceased_details WHERE member_id = $1`,
    [memberId]
  );
  console.log('DECEASED_ROW:', JSON.stringify(deceasedRow));

  await execute(
    `INSERT INTO mg.tributes (member_id, submitted_by_name, tribute_text, is_approved)
     VALUES ($1, $2, $3, $4)
     RETURNING tribute_id`,
    [memberId, 'Friend', 'A good tribute.', 1]
  );

  const tributes = await query(
    `SELECT tribute_id, submitted_by_name, is_approved FROM mg.tributes WHERE member_id = $1`,
    [memberId]
  );
  console.log('TRIBUTES:', JSON.stringify(tributes));

  await execute(
    `UPDATE mg.members SET current_status = 'Deceased' WHERE member_id = $1`,
    [memberId]
  );

  const updatedMember = await queryOne(
    `SELECT current_status FROM mg.members WHERE member_id = $1`,
    [memberId]
  );
  console.log('UPDATED_MEMBER_STATUS:', updatedMember?.current_status);

  const livingAfter = await query(
    `SELECT member_id, name, surname_name, current_status FROM mg.members WHERE current_status = 'Active'`
  );
  console.log('LIVING_MEMBER_COUNT_AFTER:', livingAfter.length);

  await cleanup(userId, hashedToken, memberId);

  console.log('END');
}

main().catch((e) => {
  console.log('ERROR:', String(e));
  cleanup(-1, 'unused', -1).finally(() => pool.end());
  process.exitCode = 1;
}).finally(() => pool.end());