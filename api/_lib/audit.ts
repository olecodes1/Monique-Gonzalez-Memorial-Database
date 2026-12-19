import type { VercelRequest } from '@vercel/node';
import { execute } from './db.js';
import { getIp } from './http.js';

export interface AuditUser {
  user_id: number | null;
  username: string | null;
}

/** Insert an audit row into mg_audit_log. Never throws — audit must not break the request. */
export async function audit(
  action: string,
  req: VercelRequest,
  user: AuditUser | null,
  context: Record<string, unknown> = {},
): Promise<void> {
  try {
    await execute(
      'INSERT INTO mg_audit_log (action, user_id, username, ip, context) VALUES (?, ?, ?, ?, ?)',
      [
        action.toUpperCase().slice(0, 60),
        user?.user_id ?? null,
        user?.username ?? null,
        getIp(req),
        JSON.stringify(context),
      ],
    );
  } catch (err) {
    console.error('[MG] audit failed:', err);
  }
}
