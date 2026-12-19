// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import membersHandler from '../../api/members';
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

describe('GET /api/members', () => {
  it('returns paginated members for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ member_id: 1, name: 'Alice' }] as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET', url: '/api/members', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { members: unknown[] } };
    expect(body.data?.members).toHaveLength(1);
  });

  it('scopes members to the conference for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET', url: '/api/members', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const [sql, params] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
    expect(params).toEqual(expect.arrayContaining([7]));
  });
});

describe('POST /api/members', () => {
  it('creates a deceased member for conference_admin in their own conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(execute).mockResolvedValue({ insertId: 10 } as never);

    const res = mockRes();
    await membersHandler(
      mockReq({
        method: 'POST',
        url: '/api/members',
        body: {
          name: 'Anna',
          surname_name: 'Smith',
          email: 'anna@example.com',
          member_no: 'M-1',
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const body = res.body as unknown as {
      data?: { member_id: number; current_status: string; has_deceased: boolean };
    };
    expect(body.data).toMatchObject({ member_id: 10, current_status: 'Deceased', has_deceased: false });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[1]).toBe(7);
    expect(audit).toHaveBeenCalledWith('ADD_MEMBER', expect.anything(), baseUser, {
      member_id: 10,
      name: 'Anna Smith',
    });
  });

  it('rejects a member without names', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'POST', url: '/api/members', body: {} }), res);

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks viewers from creating a member', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);

    const res = mockRes();
    await membersHandler(
      mockReq({ method: 'POST', url: '/api/members', body: { name: 'Anna', surname_name: 'Smith' } }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('/api/members/:id', () => {
  it('returns 404 when the member is not found', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);
    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET', url: '/api/members/99' }), res);

    expect(res.statusCode).toBe(404);
  });

  it('returns 403 when opening a member from another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ member_id: 20, conference_id: 4 } as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET', url: '/api/members/20' }), res);

    expect(res.statusCode).toBe(403);
  });

  it('lets superadmin update a member', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne)
      .mockResolvedValueOnce({ member_id: 33, conference_id: null, profile_photo_path: null } as never)
      .mockResolvedValueOnce(null as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 0 } as never);

    const res = mockRes();
    await membersHandler(
      mockReq({
        method: 'PATCH',
        url: '/api/members/33',
        body: { name: 'Al', surname_name: 'Smith' },
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(String(vi.mocked(execute).mock.calls[0][0])).toContain('UPDATE mg_members SET');
    expect(audit).toHaveBeenCalledWith('UPDATE_MEMBER', expect.anything(), superadmin, { member_id: 33 });
  });

  it('blocks conference_admin from updating another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 35, conference_id: 3 } as never);

    const res = mockRes();
    await membersHandler(
      mockReq({
        method: 'PATCH',
        url: '/api/members/35',
        body: { name: 'Al', surname_name: 'Smith' },
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('allows superadmin to delete a member', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({
      member_id: 12,
      conference_id: null,
      name: 'A',
      surname_name: 'B',
      profile_photo_path: null,
    } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'DELETE', url: '/api/members/12' }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_members', 12, null, 1);
    expect(audit).toHaveBeenCalledWith('DELETE_MEMBER', expect.anything(), superadmin, {
      member_id: 12,
      name: 'A B',
    });
  });

  it('blocks conference_admin from deleting a member', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 13, conference_id: 7 } as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'DELETE', url: '/api/members/13' }), res);

    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });
});
