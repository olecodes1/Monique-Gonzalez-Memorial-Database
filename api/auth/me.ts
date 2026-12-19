import { requireAuth } from '../_lib/auth.js';
import { api, ok, requireMethod } from '../_lib/http.js';

/** GET /api/auth/me — current user. */
export default api(async (req, res) => {
  if (!requireMethod(req, res, ['GET'])) return;
  const user = await requireAuth(req, { allowMustChange: true });
  ok(res, { user });
});

export const config = {
  runtime: 'experimental-edge',
} as const;
