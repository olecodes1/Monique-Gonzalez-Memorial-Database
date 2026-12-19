import { requireAuth } from './_lib/auth.js';
import { query } from './_lib/db.js';
import { api, ok, requireMethod } from './_lib/http.js';

/** GET /api/conferences */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  await requireAuth(req);
  const rows = await query<{ conference_id: number; conference_name: string }>(
    'SELECT conference_id, conference_name FROM mg_conferences ORDER BY conference_name',
  );
  ok(res, rows);
});

export const config = {
  runtime: 'experimental-edge',
} as const;
