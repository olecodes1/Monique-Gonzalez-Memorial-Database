// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authIndexes from '../../api/auth';
import loginHandler from '../../api/auth/login';
import logoutHandler from '../../api/auth/logout';
import meHandler from '../../api/auth/me';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    dbConfigured: () => true,
    execute: vi.fn().mockResolvedValue({ insertId: 1 }),
    query: vi.fn().mockResolvedValue([]),
    queryOne: vi.fn(),
  };
});
vi.mock('../../api/_lib/audit.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, audit: vi.fn() };
});

function authBase(): SessionUser {
  return {
    user_id: 2,
    username: 'conf',
    role: 'conference_admin',
    full_name: 'Conference Admin',
    email: null,
    conference_id: 7,
    must_change_password: false,
  };
}

function authSuperadmin(): SessionUser {
  return {
    user_id: 1,
    username: 'superadmin',
    role: 'superadmin',
    full_name: null,
    email: null,
    conference_id: null,
    must_change_password: false,
  };
}

function authViewer(): SessionUser {
  return {
    user_id: 3,
    username: 'viewer',
    role: 'viewer',
    full_name: null,
    email: null,
    conference_id: null,
    must_change_password: false,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/auth', () => {
  it('returns 405 for unsupported method', async () => {
    const res = mockRes();
    await authIndexes(mockReq({ method: 'DELETE' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('returns current user for superadmin', async () => {
    const auth = vi.fn().mockResolvedValue(authSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await authIndexes(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { current_user?: { full_name: unknown; conference_id: unknown } } };
    expect(apiBody.data?.current_user?.full_name).toBeNull();
    expect(apiBody.data?.current_user?.conference_id).toBeNull();
    expect(vi.mocked(dbConfigured)).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns current user for conference_admin', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await authIndexes(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { current_user?: { full_name: unknown; conference_id: unknown } } };
    expect(apiBody.data?.current_user?.full_name).toBe('Conference Admin');
    expect(apiBody.data?.current_user?.conference_id).toBe(7);
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns current user for viewer', async () => {
    const auth = vi.fn().mockResolvedValue(authViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await authIndexes(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { current_user?: { full_name: unknown } } };
    expect(apiBody.data?.current_user?.full_name).toBeNull();
    expect(audit).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/login', () => {
  it('returns 405 for unsupported method', async () => {
    const res = mockRes();
    await loginHandler(mockReq({ method: 'PATCH' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('creates a superadmin login session', async () => {
    const auth = vi.fn().mockResolvedValue(authSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(execute).mockResolvedValue({ insertId: 1 } as never);

    const res = mockRes();
    await loginHandler(mockReq({ body: { username: 'superadmin', password: 'secret', remember: true } }), res);

    expect(res.statusCode).toBe(201);
    expect(audit).toHaveBeenCalledWith('LOGIN', expect.anything(), authSuperadmin());
  });

  it('creates a conference_admin login session', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(execute).mockResolvedValue({ insertId: 2 } as never);

    const res = mockRes();
    await loginHandler(mockReq({ body: { username: 'conf', password: 'secret' } }), res);

    expect(res.statusCode).toBe(201);
    expect(audit).toHaveBeenCalledWith('LOGIN', expect.anything(), authBase());
  });

  it('returns 401 when password is wrong', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await loginHandler(mockReq({ body: { username: 'conf', password: 'wrongpassword' } }), res);

    expect(res.statusCode).toBe(401);
  });

  it('returns 400 when username is missing', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await loginHandler(mockReq({ body: {} }), res);

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/logout', () => {
  it('returns 405 for unsupported method', async () => {
    const res = mockRes();
    await logoutHandler(mockReq({ method: 'GET' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('invalidates session and returns 200', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(execute).mockResolvedValue({ affectedRows: 1 } as never);

    const res = mockRes();
    await logoutHandler(mockReq({ body: {} }), res);

    expect(res.statusCode).toBe(200);
    const [params] = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params.command).toBe('DELETE FROM mg_sessions WHERE user_id = ?');
    expect(params.user_id).toBe(2);
    expect(audit).toHaveBeenCalledWith('LOGOUT', expect.anything(), authBase(), { user_id: 2 });
  });

  it('returns 401 when not authenticated', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await logoutHandler(mockReq({ body: {} }), res);

    expect(res.statusCode).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('GET /api/auth/me', () => {
  it('returns 405 for unsupported method', async () => {
    const res = mockRes();
    await meHandler(mockReq({ method: 'POST' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('returns current user for superadmin', async () => {
    const auth = vi.fn().mockResolvedValue(authSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await meHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { current_user?: { full_name: unknown; conference_id: unknown } } };
    expect(apiBody.data?.current_user?.full_name).toBeNull();
    expect(apiBody.data?.current_user?.conference_id).toBeNull();
    expect(vi.mocked(dbConfigured)).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns current user for conference_admin', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await meHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { current_user?: { full_name: unknown; conference_id: unknown } } };
    expect(apiBody.data?.current_user?.full_name).toBe('Conference Admin');
    expect(apiBody.data?.current_user?.conference_id).toBe(7);
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns current user for viewer', async () => {
    const auth = vi.fn().mockResolvedValue(authViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await meHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { current_user?: { full_name: unknown } } };
    expect(apiBody.data?.current_user?.full_name).toBeNull();
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns 401 when not authenticated', async () => {
    const auth = vi.fn().mockResolvedValue(authBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await meHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });
});
