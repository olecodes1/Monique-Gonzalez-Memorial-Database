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

async function main() {
  console.log('START');

  console.log('PG_TEST:', (await pool.query('SELECT NOW() AS now')).rows[0].now);

  try {
    const rows = await query(
      `SELECT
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
       LIMIT 150`
    );

    console.log('ROTATOR_TOTAL:', rows.length);

    if (rows.length > 0) {
      const slide = rows[0];
      console.log('ROTATOR_SLIDE:', JSON.stringify({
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
      }, null, 2));
    } else {
      console.log('ROTATOR_SLIDE: none found');
    }
  } catch (e) {
    console.log('ROTATOR_CHECK_ERROR:', String(e));
  }

  console.log('END');
}

main().catch((e) => {
  console.log('ERROR:', String(e));
  process.exitCode = 1;
}).finally(() => pool.end());