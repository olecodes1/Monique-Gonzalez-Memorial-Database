// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authHandler from '../../api/auth';
import { audit } from '../../api/_lib/audit';
import { getSessionUser, requireAuth, type SessionUser } from '../../api/_lib/auth';
import { HttpError } from '../../api/_lib/http';
import { execute, queryOne } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/db.js')>();
  return {
    ...actual,
    dbConfigured: () => true,
    execute: vi.fn().mockResolvedValue({ insertId: 1 }),
    query: vi.fn().mockResolvedValue([]),
    queryOne: vi.fn(),
  };
});
vi.mock('../../api/_lib/audit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/audit.js')>();
  return { ...actual, audit: vi.fn() };
});
vi.mock('../../api/_lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/auth.js')>();
  return { ...actual, requireAuth: vi.fn(), getSessionUser: vi.fn() };
});

const baseUser: SessionUser = {
  user_id: 2,
  username: 'conf',
  role: 'conference_admin',
  full_name: 'Conference Admin',
  email: null,
  conference_id: 7,
  must_change_password: false,
};

const superadmin: SessionUser = {
  user_id: 1,
  username: 'superadmin',
  role: 'superadmin',
  full_name: null,
  email: null,
  conference_id: null,
  must_change_password: false,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/auth/me', () => {
  it('returns the current user for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);

    const res = mockRes();
    await authHandler(mockReq({ method: 'GET', url: '/api/auth/me' }), res);

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { user?: { full_name: unknown; conference_id: unknown } } };
    expect(body.data?.user?.full_name).toBeNull();
    expect(body.data?.user?.conference_id).toBeNull();
    expect(requireAuth).toHaveBeenCalledWith(expect.anything(), { allowMustChange: true });
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns the current user for conference_admin through the rewrite action', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);

    const res = mockRes();
    await authHandler(mockReq({ method: 'GET', url: '/api/auth', query: { action: 'me' } }), res);

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { user?: { full_name: unknown; conference_id: unknown } } };
    expect(body.data?.user?.full_name).toBe('Conference Admin');
    expect(body.data?.user?.conference_id).toBe(7);
  });

  it('returns 401 when there is no session', async () => {
    vi.mocked(requireAuth).mockRejectedValue(new HttpError(401, 'Please sign in.'));

    const res = mockRes();
    await authHandler(mockReq({ method: 'GET', url: '/api/auth/me' }), res);

    expect(res.statusCode).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session cookie and audits the logout', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(baseUser);
    vi.mocked(execute).mockResolvedValue({ insertId: 0 } as never);

    const res = mockRes();
    await authHandler(
      mockReq({
        method: 'POST',
        url: '/api/auth/logout',
        headers: { cookie: 'mg_sess=abc123' },
        body: {},
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(String(res.headers['set-cookie'])).toContain('Max-Age=0');
    expect(audit).toHaveBeenCalledWith('LOGOUT', expect.anything(), baseUser);
    expect(String(vi.mocked(execute).mock.calls[0][0])).toContain('DELETE FROM mg_sessions');
  });

  it('still returns 200 when no one is signed in', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(null);

    const res = mockRes();
    await authHandler(mockReq({ method: 'POST', url: '/api/auth/logout', body: {} }), res);

    expect(res.statusCode).toBe(200);
    expect(audit).not.toHaveBeenCalled();
  });
});

describe('unsupported requests', () => {
  it('returns 405 for an unknown method on a known path', async () => {
    const res = mockRes();
    await authHandler(mockReq({ method: 'DELETE', url: '/api/auth/me' }), res);

    expect(res.statusCode).toBe(405);
  });

  it('returns 405 for a bare /api/auth request', async () => {
    const res = mockRes();
    await authHandler(mockReq({ method: 'GET', url: '/api/auth' }), res);

    expect(res.statusCode).toBe(405);
  });
});

describe('POST /api/auth/login validation', () => {
  it('returns 400 when the username or password is missing', async () => {
    const res = mockRes();
    await authHandler(
      mockReq({ method: 'POST', url: '/api/auth/login', body: { username: 'superadmin', password: '' } }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(queryOne).not.toHaveBeenCalled();
  });
});
