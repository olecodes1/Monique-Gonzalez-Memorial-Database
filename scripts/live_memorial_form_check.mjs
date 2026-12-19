import {Pool, types as pgTypes} from 'pg';

const url =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_fDeaY17MmVnb@ep-dawn-frog-bmj4nio2-pooler.c-18.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({connectionString: url, max: 1, connectionTimeoutMillis: 8000});

pgTypes.setTypeParser(1184, (val) => val);

async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}

async function execute(sql, params = []) {
  const result = await pool.query(sql, params);
  const id =
    Number(result.rows[0]?.user_id ?? 0) ||
    Number(result.rows[0]?.member_id ?? 0) ||
    Number(result.rows[0]?.insert_id ?? 0) ||
    Number(result.rows[0]?.id ?? 0);
  return {insertId: id};
}

async function main() {
  console.log('START');

  console.log('PG_TEST:', (await pool.query('SELECT NOW() AS now')).rows[0].now);

  try {
    const member = await execute(
      `INSERT INTO mg.members (name, surname_name, church_name, area_name, component, dob, current_status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING member_id`,
      ['Memorial Test', 'Member', 'Test Church', 'Test Area', 'Y', '1990-01-01', 'Active']
    );

    console.log('CREATED_MEMBER_ID:', member.insertId);

    await pool.query(
      `INSERT INTO mg.deceased_details (member_id, date_of_passing, place_of_passing, cause_of_passing, date_of_funeral, place_of_funeral, officiating_minister, age_at_passing, years_in_ypd, roles_held, achievements, tribute_summary, memorial_year, included_in_service)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [member.insertId, '2026-01-01', 'Test City', 'Illness', '2026-01-10', 'Test City', 'Reverend Test', 40, 10, 'Test role', 'Test achievement', 'A faithful member.', 2026, 'Pending']
    );

    console.log('MARKED_DECEASED_OK');

    const full = await query(
      `SELECT m.member_id, m.name, m.surname_name, m.church_name, m.current_status, d.detail_id, d.date_of_passing, d.place_of_passing, d.tribute_summary, d.memorial_year, d.included_in_service
       FROM mg.members m
       LEFT JOIN mg_deceased_details d ON d.member_id = m.member_id
       WHERE m.member_id = $1`,
      [member.insertId]
    );

    console.log('FORM_CHECK:', JSON.stringify(full[0] ?? null, null, 2));

    await pool.query('DELETE FROM mg.deceased_details WHERE member_id = $1', [member.insertId]);
    await pool.query('DELETE FROM mg.members WHERE member_id = $1', [member.insertId]);

    console.log('END');
  } catch (e) {
    console.log('MEMORIAL_CHECK_ERROR:', String(e));
  }
}

main().catch((e) => {
  console.log('ERROR:', String(e));
  process.exitCode = 1;
}).finally(() => pool.end());