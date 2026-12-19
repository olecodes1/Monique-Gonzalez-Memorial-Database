// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authHandler from '../../api/auth';
import { audit } from '../../api/_lib/audit';
import { createSession, setSessionCookie, clearSessionCookie, destroySessionByToken, getSessionToken, getSessionUser } from '../../api/_lib/auth';
import { execute, queryOne } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    dbConfigured: () => true,
    execute: vi.fn().mockResolvedValue({ insertId: 1 }),
    queryOne: vi.fn(),
  };
});
vi.mock('../../api/_lib/audit.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, audit: vi.fn() };
});
vi.mock('../../api/_lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  const authMock = {
    requireAuth: vi.fn(),
    normalizeHash: (h: string) => h,
    createSession: vi.fn().mockResolvedValue('token-1'),
    setSessionCookie: vi.fn(),
    clearSessionCookie: vi.fn(),
    destroySessionByToken: vi.fn(),
    getSessionToken: vi.fn(),
    getSessionUser: vi.fn(),
  };
  return { ...actual, ...authMock };
});

const superadmin = {
  user_id: 1,
  username: 'superadmin',
  role: 'superadmin' as const,
  full_name: null,
  email: null,
  conference_id: null,
  must_change_password: false,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /api/auth/login', () => {
  it('returns 400 when credentials are missing', async () => {
    const res = mockRes();
    await authHandler(mockReq({ method: 'POST', body: { username: '', password: '' } }), res);
    expect(res.statusCode).toBe(400);
  });

  it('locks out after repeated failed attempts', async () => {
    vi.mocked(queryOne).mockResolvedValueOnce({ c: 5 } as never);
    const res = mockRes();
    await authHandler(mockReq({ method: 'POST', body: { username: 'bad', password: 'bad' } }), res);
    expect(res.statusCode).toBe(429);
    expect(audit).toHaveBeenCalledWith('LOGIN_FAILED', expect.anything(), null, { username: 'bad', reason: 'rate_limited' });
  });

  it('returns 401 for an invalid password', async () => {
    vi.mocked(queryOne).mockResolvedValueOnce({ c: 0 } as never);
    vi.mocked(queryOne).mockResolvedValueOnce(null as never);
    const res = mockRes();
    await authHandler(mockReq({ method: 'POST', body: { username: 'missing', password: 'bad' } }), res);
    expect(res.statusCode).toBe(401);
    expect(audit).toHaveBeenCalledWith('LOGIN_FAILED', expect.anything(), null, { username: 'missing' });
  });

  it('returns 401 when the user is not found', async () => {
    vi.mocked(queryOne).mockResolvedValueOnce({ c: 0 } as never);
    vi.mocked(queryOne).mockResolvedValueOnce({ user_id: 1, username: 'found', password_hash: 'hash', role: 'superadmin', full_name: null, email: null, conference_id: null, must_change_password: 0 } as never);
    const res = mockRes();
    await authHandler(mockReq({ method: 'POST', body: { username: 'found', password: 'wrong' } }), res);
    expect(res.statusCode).toBe(401);
  });

  it('creates a session for a valid login', async () => {
    vi.mocked(queryOne).mockResolvedValueOnce({ c: 0 } as never);
    vi.mocked(queryOne).mockResolvedValueOnce({ user_id: 1, username: 'superadmin', password_hash: 'hash', role: 'superadmin', full_name: 'Admin', email: null, conference_id: null, must_change_password: 0 } as never);
    vi.mocked(execute).mockResolvedValue({} as never);

    const res = mockRes();
    await authHandler(mockReq({ method: 'POST', body: { username: 'superadmin', password: 'good' } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ user: { username: 'superadmin', role: 'superadmin', full_name: 'Admin' } });
    expect(createSession).toHaveBeenCalledWith(1, expect.anything());
    expect(setSessionCookie).toHaveBeenCalledWith(res, 'token-1');
  });
});

describe('POST /api/auth/logout', () => {
  it('clears the session cookie', async () => {
    vi.mocked(getSessionUser).mockResolvedValue(superadmin);
    vi.mocked(getSessionToken).mockReturnValue('token-1');
    vi.mocked(destroySessionByToken).mockResolvedValue(undefined);

    const res = mockRes();
    await authHandler(mockReq({ method: 'POST' }), res);
    expect(res.statusCode).toBe(200);
    expect(destroySessionByToken).toHaveBeenCalledWith('token-1');
    expect(clearSessionCookie).toHaveBeenCalledWith(res);
    expect(audit).toHaveBeenCalledWith('LOGOUT', expect.anything(), superadmin);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);

    const res = mockRes();
    await authHandler(mockReq({ method: 'GET' }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ user: superadmin });
  });
});
