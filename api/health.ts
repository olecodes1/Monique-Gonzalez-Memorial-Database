import { queryOne } from './_lib/db.js';
import { api, ok, json, requireMethod } from './_lib/http.js';

/** GET /api/health — database connectivity check. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  try {
    const row = await queryOne<{ ok: number }>('SELECT 1 AS ok');
    const tables = await queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM information_schema.tables
       WHERE table_schema = 'mg' AND table_name IN
       ('sessions','audit_log','login_attempts')`,
    );
    ok(res, {
      status: 'ok',
      database: Boolean(row?.ok),
      migrations_applied: Number(tables?.c || 0) === 3,
    });
  } catch (err) {
    console.error('[MG] health check failed:', err);
    json(res, 503, { error: 'Database unavailable.', data: { status: 'error', database: false } });
  }
});

export const config = {
  runtime: 'nodejs',
} as const;
