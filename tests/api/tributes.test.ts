// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import tributesHandler from '../../api/tributes';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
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
vi.mock('../../api/_lib/softDelete.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/softDelete.js')>();
  return { ...actual, softDelete: vi.fn(), restoreDeleted: vi.fn() };
});
vi.mock('../../api/_lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/auth.js')>();
  return { ...actual, requireAuth: vi.fn() };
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

const viewer: SessionUser = {
  user_id: 3,
  username: 'viewer',
  role: 'viewer',
  full_name: null,
  email: null,
  conference_id: null,
  must_change_password: false,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/tributes', () => {
  it('shows only approved tributes to viewers', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);
    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'GET', url: '/api/tributes', query: { page: '1', member_id: '42' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(String(vi.mocked(queryOne).mock.calls[0][0])).toContain('t.is_approved = 1');
    expect(vi.mocked(query).mock.calls[0][1]).toEqual(expect.arrayContaining([42]));
  });

  it('returns tributes with a pending count', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne)
      .mockResolvedValueOnce({ c: 1 } as never)
      .mockResolvedValueOnce({ c: 3 } as never);
    vi.mocked(query).mockResolvedValue([{ tribute_id: 1, tribute_text: 'First tribute.' }] as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'GET', url: '/api/tributes', query: { page: '1', approved: '0' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { tributes: unknown[]; pendingCount: number } };
    expect(body.data?.tributes).toHaveLength(1);
    expect(body.data?.pendingCount).toBe(3);
    expect(vi.mocked(queryOne).mock.calls[0][1]).toEqual(expect.arrayContaining([0]));
  });

  it('scopes conference_admin to their own conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET', url: '/api/tributes', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    expect(String(vi.mocked(queryOne).mock.calls[0][0])).toContain('m.conference_id = ?');
    expect(vi.mocked(queryOne).mock.calls[0][1]).toEqual(expect.arrayContaining([7]));
  });
});

describe('POST /api/tributes', () => {
  it('publishes a superadmin tribute immediately', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 42, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 1 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST',
        url: '/api/tributes',
        body: {
          member_id: 42,
          submitted_by_name: 'Friend',
          tribute_text: 'Simple tribute.',
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const body = res.body as unknown as { data?: { tribute_id: number; is_approved: boolean } };
    expect(body.data).toMatchObject({ tribute_id: 1, is_approved: true });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[0]).toBe(42);
    expect(params[6]).toBe(1);
    expect(audit).toHaveBeenCalledWith('ADD_TRIBUTE', expect.anything(), superadmin, { member_id: 42 });
  });

  it('keeps a conference_admin tribute unapproved for review', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 13, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 2 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST',
        url: '/api/tributes',
        body: {
          member_id: 13,
          submitted_by_name: 'Family',
          tribute_text: 'A loving tribute.',
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const body = res.body as unknown as { data?: { tribute_id: number; is_approved: boolean } };
    expect(body.data).toMatchObject({ tribute_id: 2, is_approved: false });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[6]).toBe(0);
  });

  it('returns 403 when conference_admin submits for another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 81, conference_id: 2 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST',
        url: '/api/tributes',
        body: {
          member_id: 81,
          submitted_by_name: 'Family',
          tribute_text: 'No valid conference.',
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects a missing tribute text and missing author name', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);

    let res = mockRes();
    await tributesHandler(mockReq({ method: 'POST', url: '/api/tributes', body: {} }), res);
    expect(res.statusCode).toBe(400);

    res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST',
        url: '/api/tributes',
        body: { member_id: 42, tribute_text: 'No name.' },
      }),
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('/api/tributes/:id', () => {
  it('lets superadmin approve a tribute', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue({ tribute_id: 1, member_id: 42 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 0 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'PATCH', url: '/api/tributes/1', body: { action: 'approve' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { is_approved: boolean } };
    expect(body.data?.is_approved).toBe(true);
    expect(String(vi.mocked(execute).mock.calls[0][0])).toContain('UPDATE mg_tributes SET is_approved = 1');
    expect(audit).toHaveBeenCalledWith('APPROVE_TRIBUTE', expect.anything(), superadmin, { tribute_id: 1 });
  });

  it('lets superadmin reject a tribute with a soft delete', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue({ tribute_id: 1, member_id: 42 } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'PATCH', url: '/api/tributes/1', body: { action: 'reject' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { is_approved: boolean } };
    expect(body.data?.is_approved).toBe(false);
    expect(softDelete).toHaveBeenCalledWith('mg_tributes', 1, null, 1);
    expect(audit).toHaveBeenCalledWith('REJECT_TRIBUTE', expect.anything(), superadmin, { tribute_id: 1 });
  });

  it('blocks conference_admin from approving or rejecting', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ tribute_id: 1, member_id: 42 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'PATCH', url: '/api/tributes/1', body: { action: 'approve' } }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
    expect(softDelete).not.toHaveBeenCalled();
  });

  it('returns 404 when the tribute is not found', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'PATCH', url: '/api/tributes/999', body: { action: 'approve' } }),
      res,
    );

    expect(res.statusCode).toBe(404);
  });

  it('rejects GET on a single tribute', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET', url: '/api/tributes/1' }), res);

    expect(res.statusCode).toBe(405);
    expect(softDelete).not.toHaveBeenCalled();
  });
});
