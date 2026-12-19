import {Pool} from 'pg';

const url = 'postgresql://neondb_owner:npg_fDeaY17MmVnb@ep-dawn-frog-bmj4nio2-pooler.c-18.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
const pool = new Pool({connectionString: url, max: 1, connectionTimeoutMillis: 8000});

(async () => {
  try {
    const conn = await pool.connect();
    console.log('CONNECTED_OK');
    console.log('DATABASE:', (await conn.query('SELECT current_database()')).rows[0].current_database);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS mg.conferences (
        conference_id SERIAL PRIMARY KEY,
        conference_name TEXT NOT NULL,
        area_name TEXT,
        deleted_at TIMESTAMPTZ
      )
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS mg.tributes (
        tribute_id SERIAL PRIMARY KEY,
        member_id INTEGER NOT NULL,
        submitted_by_name TEXT NOT NULL,
        submitted_by_church TEXT,
        submitted_by_conference TEXT,
        relationship TEXT,
        tribute_text TEXT NOT NULL,
        is_approved SMALLINT NOT NULL DEFAULT 0,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS mg.media (
        media_id SERIAL PRIMARY KEY,
        member_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        media_type TEXT NOT NULL,
        category TEXT,
        caption TEXT,
        file_path TEXT NOT NULL,
        file_size_bytes INTEGER,
        taken_date DATE,
        uploaded_by INTEGER,
        deleted_at TIMESTAMPTZ,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS mg.documents (
        document_id SERIAL PRIMARY KEY,
        member_id INTEGER NOT NULL,
        document_type TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        file_path TEXT NOT NULL,
        file_size_bytes INTEGER,
        uploaded_by INTEGER,
        deleted_at TIMESTAMPTZ,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS mg.deleted_items (
        deleted_id SERIAL PRIMARY KEY,
        entity_table TEXT NOT NULL,
        entity_id INTEGER NOT NULL,
        source_path TEXT,
        data_json TEXT,
        deleted_by INTEGER,
        deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        restored_at TIMESTAMPTZ
      )
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS mg.login_attempts (
        login_attempt_id SERIAL PRIMARY KEY,
        ip TEXT NOT NULL,
        username TEXT,
        attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const tables = await conn.query(`
      SELECT table_schema, table_name
      FROM information_schema.tables
      WHERE table_type = 'BASE TABLE'
        AND table_catalog = current_database()
        AND table_schema = 'mg'
      ORDER BY table_name
    `);

    console.log('MG_TABLES:');
    for (const t of tables.rows) {
      console.log(t.table_schema + '.' + t.table_name);
    }

    const cols = await conn.query(`
      SELECT table_schema, table_name, column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'mg'
      ORDER BY table_name, ordinal_position
    `);

    console.log('MG_COLUMNS:');
    for (const c of cols.rows) {
      console.log(c.table_name + '.' + c.column_name + ' ' + c.data_type + ' ' + c.is_nullable);
    }

    conn.release();
  } catch (e) {
    console.log('ERROR:', String(e));
  } finally {
    await pool.end();
  }
})();