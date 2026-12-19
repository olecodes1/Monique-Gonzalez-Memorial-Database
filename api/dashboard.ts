import { requireAuth } from './_lib/auth.js';
import { query, queryOne } from './_lib/db.js';
import { api, ok, requireMethod } from './_lib/http.js';

/** GET /api/dashboard — stats + recent deceased (same as PHP index.php). */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  await requireAuth(req);

  if (req.query.view === 'conferences') {
    const rows = await query<{ conference_id: number; conference_name: string }>(
      'SELECT conference_id, conference_name FROM mg_conferences ORDER BY conference_name',
    );
    ok(res, rows);
    return;
  }

  const [totalMembers, totalDeceased, pendingApproval, pendingTributes] = await Promise.all([
    queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM mg_members WHERE deleted_at IS NULL'),
    queryOne<{ c: number }>(
      "SELECT COUNT(*) AS c FROM mg_members WHERE current_status='Deceased' AND deleted_at IS NULL",
    ),
    queryOne<{ c: number }>(
      "SELECT COUNT(*) AS c FROM mg_deceased_details WHERE included_in_service='Pending'",
    ),
    queryOne<{ c: number }>(
      'SELECT COUNT(*) AS c FROM mg_tributes WHERE is_approved=0 AND deleted_at IS NULL',
    ),
  ]);

  const recentDeceased = await query(
    `SELECT m.member_id, m.name, m.surname_name, m.conference_id,
            d.date_of_passing, d.included_in_service,
            c.conference_name
     FROM mg_members m
     JOIN mg_deceased_details d ON d.member_id = m.member_id
     LEFT JOIN mg_conferences c ON c.conference_id = m.conference_id
     WHERE m.deleted_at IS NULL
     ORDER BY d.date_of_passing DESC
     LIMIT 5`,
  );

  ok(res, {
    stats: {
      totalMembers: Number(totalMembers?.c || 0),
      totalDeceased: Number(totalDeceased?.c || 0),
      pendingApproval: Number(pendingApproval?.c || 0),
      pendingTributes: Number(pendingTributes?.c || 0),
    },
    recentDeceased,
  });
});

export const config = {
  runtime: 'nodejs',
} as const;
