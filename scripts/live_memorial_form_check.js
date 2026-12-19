const {Pool, types: pgTypes} = require('pg');

const url =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_fDeaY17MmVnb@ep-dawn-frog-bmj4nio2-pooler.c-18.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({connectionString: url, max: 1, connectionTimeoutMillis: 8000});

pgTypes.setTypeParser(1184, (val) => val);

function query(sql, params = []) {
  return pool.query(sql, params).then((r) => r.rows);
}

async function main() {
  console.log('START');

  try {
    const member = await pool.query(
      `INSERT INTO mg.members (name, surname_name, church_name, area_name, component, dob, current_status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING member_id`,
      ['Memorial Test', 'Member', 'Test Church', 'Test Area', 'Y', '1990-01-01', 'Active']
    );

    const memberId = Number(member.rows[0]?.member_id ?? 0);
    console.log('CREATED_MEMBER_ID:', memberId);

    await pool.query(
      `INSERT INTO mg.deceased_details (member_id, date_of_passing, place_of_passing, cause_of_passing, date_of_funeral, place_of_funeral, officiating_minister, age_at_passing, years_in_ypd, roles_held, achievements, tribute_summary, memorial_year, included_in_service)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [memberId, '2026-01-01', 'Test City', 'Illness', '2026-01-10', 'Test City', 'Reverend Test', 40, 10, 'Test role', 'Test achievement', 'A faithful member.', 2026, 'Pending']
    );

    console.log('MARKED_DECEASED_OK');

    const full = await pool.query(
      `SELECT m.member_id, m.name, m.surname_name, m.church_name, m.current_status, d.detail_id, d.date_of_passing, d.place_of_passing, d.tribute_summary, d.memorial_year, d.included_in_service
       FROM mg.members m
       LEFT JOIN mg_deceased_details d ON d.member_id = m.member_id
       WHERE m.member_id = $1`,
      [memberId]
    );

    console.log('FORM_CHECK:', JSON.stringify(full.rows[0], null, 2));

    await pool.query('DELETE FROM mg.deceased_details WHERE member_id = $1', [memberId]);
    await pool.query('DELETE FROM mg.members WHERE member_id = $1', [memberId]);

    console.log('END');
  } catch (e) {
    console.log('MEMORIAL_CHECK_ERROR:', String(e));
  }
}

main().catch((e) => {
  console.log('ERROR:', String(e));
  process.exitCode = 1;
}).finally(() => pool.end());