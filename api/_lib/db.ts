import { Pool, types as pgTypes } from 'pg';

type InsertResult = { insertId: number };

let pool: Pool | null = null;

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * The API code is written with MySQL-style table names (mg_members),
 * `?` placeholders and backtick quoting. The live database uses the
 * Postgres schema `mg` with tables named `members`, `users`, etc.
 * Translate those constructs here in one place.
 */
export function translateSql(sql: string): string {
  let out = sql;
  // mg_members -> mg.members (only outside single-quoted strings)
  out = out.replace(/\bmg_([a-z][a-z0-9_]*)\b/g, 'mg.$1');
  // DATE_ADD(NOW(), INTERVAL ? SECOND) / DATE_SUB -> Postgres interval math
  out = out.replace(
    /DATE_ADD\(\s*NOW\(\)\s*,\s*INTERVAL\s+\?\s+SECOND\s*\)/gi,
    "(NOW() + (INTERVAL '1 second' * ?))",
  );
  out = out.replace(
    /DATE_SUB\(\s*NOW\(\)\s*,\s*INTERVAL\s+\?\s+SECOND\s*\)/gi,
    "(NOW() - (INTERVAL '1 second' * ?))",
  );
  // Backtick identifiers -> double quotes (skip schema-qualified names later)
  out = out.replace(/`([^`]+)`/g, '"$1"');
  // `?` placeholders -> $1, $2 ... (skip placeholders inside single quotes)
  let index = 0;
  let inQuote = false;
  let result = '';
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === "'") {
      if (inQuote && out[i + 1] === "'") {
        result += "''";
        i++;
        continue;
      }
      inQuote = !inQuote;
      result += ch;
      continue;
    }
    if (ch === '?' && !inQuote) {
      index++;
      result += `$${index}`;
      continue;
    }
    result += ch;
  }
  return result;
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
  const result = await getPool().query(translateSql(sql), params);
  return result.rows as unknown as T[];
}

export async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(sql: string, params: unknown[] = []): Promise<InsertResult> {
  let text = sql.trim();
  const isInsert = /^INSERT\s+INTO/i.test(text);
  if (isInsert && !/\bRETURNING\b/i.test(text)) {
    text = `${text} RETURNING *`;
  }
  const result = await getPool().query(translateSql(text), params);
  const firstRow = result.rows[0] as Record<string, unknown> | undefined;
  const firstValue = firstRow ? Object.values(firstRow)[0] : undefined;
  const id = Number(firstValue ?? 0);
  return { insertId: Number.isFinite(id) ? id : 0 };
}
