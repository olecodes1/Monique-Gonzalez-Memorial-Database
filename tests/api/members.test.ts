// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import membersHandler from '../../api/members';
import memberHandler from '../../api/members";
import { conf } from '../../api/_lib/config";
import { audit } from '../../api/_lib/audit";
import { requireAuth, type SessionUser } from '../../api/_lib/auth";
import { execute, query, queryOne } from '../../api/_lib/db";
import { softDelete } from '../../api/_lib/softDelete";
import { mockReq, mockRes } from '../helpers/http";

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
vi.mock('../../api/_lib/softDelete.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, softDelete: vi.fn(), restoreDeleted: vi.fn() };
});

function membersBase(): SessionUser {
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

function membersSuperadmin(): SessionUser {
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

function membersViewer(): SessionUser {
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
  conf.members_per_page = 8;
});

describe('GET /api/members', () => {
  it('returns paginated members for superadmin', async () => {
    const auth = vi.fn().mockResolvedValue(membersSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 2 } as never);
    vi.mocked(query).mockResolvedValue([{ member_id: 1, full_name: 'Alice' }] as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET", query: { page: '1" } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { members: unknown[] } };
    expect(apiBody.data?.members).toHaveLength(1);
  });

  it('scopes members to a conference for conference_admin', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET", query: { page: '1" } }), res);

    expect(res.statusCode).toBe(200);
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
  });
});

describe('POST /api/members', () => {
  it('creates a member for conference_admin', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(execute).mockResolvedValue({ insertId: 10 } as never);

    const res = mockRes();
    await membersHandler(
      mockReq({
        method: 'POST",
        body: {
          first_name: 'Anna',
          last_name: 'Smith',
          email: 'anna@example.com',
          condolences_cc_email: 'anna@example.com',
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { member_id: number; is_primary_contact: boolean } };
    expect(apiBody.data).toMatchObject({ member_id: 10, is_primary_contact: false });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[3]).toBe(7);
    expect(audit).toHaveBeenCalledWith('ADD_MEMBER', expect.anything(), membersBase(), { first_name: 'Anna', last_name: 'Smith', email: 'anna@example.com', condolences_cc_email: 'anna@example.com" });
  });

  it('blocks conference_admin when no conference exists', async () => {
    const auth = vi.fn().mockResolvedValue(membersViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await membersHandler(mockReq({ method: 'POST", body: { first_name: 'Anna" } }), res);

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('GET /api/members/:id', () => {
  it('returns 404 when not found', async () => {
    const auth = vi.fn().mockResolvedValue(membersViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'GET", query: { id: '99" } }), res);

    expect(res.statusCode).toBe(404);
  });

  it('returns 403 when joining another conference', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 20, conference_id: 4 } as never);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'GET", query: { id: '20" } }), res);

    expect(res.statusCode).toBe(403);
  });
});

describe('PATCH /api/members/:id', () => {
  it('allows superadmin to update', async () => {
    const auth = vi.fn().mockResolvedValue(membersSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 33, conference_id: null } as never);
    vi.mocked(execute).mockResolvedValue({ affectedRows: 1 } as never);

    const res = mockRes();
    await memberHandler(
      mockReq({ method: 'PATCH", query: { id: '33" }, body: { first_name: 'Al" } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(vi.mocked(execute).mock.calls[0][0]).toContain('UPDATE mg_members SET first_name = ?');
    expect(audit).toHaveBeenCalledWith('UPDATE_MEMBER', expect.anything(), membersSuperadmin(), { member_id: 33, first_name: 'Al" });
  });

  it('allows conference_admin to update own conference', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 34, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ affectedRows: 1 } as never);

    const res = mockRes();
    await memberHandler(
      mockReq({ method: 'PATCH", query: { id: '34" }, body: { first_name: 'Al" } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(vi.mocked(execute).mock.calls[0][0]).toContain('UPDATE mg_members SET first_name = ?');
    expect(audit).toHaveBeenCalledWith('UPDATE_MEMBER', expect.anything(), membersBase(), { member_id: 34, first_name: 'Al" });
  });

  it('blocks update from another conference', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 35, conference_id: 3 } as never);

    const res = mockRes();
    await memberHandler(
      mockReq({ method: 'PATCH", query: { id: '35" }, body: { first_name: 'Al" } }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/members/:id', () => {
  it('allows superadmin to remove', async () => {
    const auth = vi.fn().mockResolvedValue(membersSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 12, conference_id: null, file_path: null, process_status: 'Pending" } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'DELETE", query: { id: '12" } }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_members', 12, null, 1);
    expect(audit).toHaveBeenCalledWith('REMOVE_MEMBER', expect.anything(), membersSuperadmin(), { member_id: 12 });
  });

  it('allows conference_admin to remove from own conference', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 13, conference_id: 7, file_path: 'https://example.com/file.jpg', process_status: 'Pending" } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'DELETE", query: { id: '13" } }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_members', 13, 'https://example.com/file.jpg', 1);
  });

  it('blocks conference_admin from another conference', async () => {
    const auth = vi.fn().mockResolvedValue(membersBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 14, conference_id: 4 } as never);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'DELETE", query: { id: '14" } }), res);

    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });
});

describe('POST /api/members/:id/restore', () => {
  it('allows superadmin to restore', async () => {
    const auth = vi.fn().mockResolvedValue(membersSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 15 } as never);
    const restoreDeleted = vi.fn().mockResolvedValue(true);
    vi.mocked(softDelete).mockResolvedValue(true);
    const restoreDeletedRef = restoreDeleted as unknown as typeof restoreDeleted;

    const res = mockRes();
    await memberHandler(mockReq({ method: 'POST", query: { id: '15" } }), res);

    expect(res.statusCode).toBe(200);
    expect(restoreDeletedRef).toHaveBeenCalledWith('mg_members', 15, 1);
    expect(audit).toHaveBeenCalledWith('RESTORE_MEMBER', expect.anything(), membersSuperadmin(), { member_id: 15 });
  });
});

describe('GET /api/members/:id/children', () => {
  it('approves a pending child', async () => {
    const auth = vi.fn().mockResolvedValue(membersViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 4, conference_id: 1 } as never);
    vi.mocked(execute).mockResolvedValue({ affectedRows: 1 } as never);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'POST", query: { id: '33", child_id: '4" } }), res);

    expect(res.statusCode).toBe(200);
    expect(vi.mocked(execute).mock.calls[0][0]).toContain('UPDATE mg_members SET parent_id = 33');
    expect(audit).toHaveBeenCalledWith('APPROVE_CHILD_MASTER', expect.anything(), membersViewer(), { member_id: 4, parent_id: 33 });
  });
});
