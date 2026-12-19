import { Pool, types as pgTypes } from 'pg';

type InsertResult = { insertId: number };

let pool: Pool | null = null;

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPool(): Pool {
  if (pool) return pool;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set.');
  }

  pool = new Pool({
    connectionString: url,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 2_000,
    allowExitOnIdle: true,
  });

  return pool;
}

const DATE_OID = 1184 as const;
pgTypes.setTypeParser(DATE_OID, (val: string | null) => {
  if (!val) return null;
  return val;
});

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await getPool().query(sql, params);
  return result.rows as unknown as T[];
}

export async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(sql: string, params: unknown[] = []): Promise<InsertResult> {
  const result = await getPool().query(sql, params);
  const id = Number(result.rows[0]?.id ?? 0);
  return { insertId: id };
}

export {};
