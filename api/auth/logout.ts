import { audit } from '../_lib/audit.js';
import {
  clearSessionCookie,
  destroySessionByToken,
  getSessionToken,
  getSessionUser,
} from '../_lib/auth.js';
import { api, ok, requireMethod } from '../_lib/http.js';

/** POST /api/auth/logout */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['POST'])) return;

  const user = await getSessionUser(req).catch(() => null);
  const token = getSessionToken(req);
  if (token) await destroySessionByToken(token);
  if (user) await audit('LOGOUT', req, user);

  clearSessionCookie(res);
  ok(res, { ok: true });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
