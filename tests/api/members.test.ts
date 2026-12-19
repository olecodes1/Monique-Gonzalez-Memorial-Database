// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import membersHandler from '../../api/members';
import memberHandler from '../../api/members';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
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
vi.mock('../../api/_lib/softDelete.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, softDelete: vi.fn(), restoreDeleted: vi.fn() };
});
vi.mock('../../api/_lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  const authMock = { requireAuth: vi.fn(), normalizeHash: (h: string) => h };
  return { ...actual, ...authMock };
});

function membersConfAdmin(): SessionUser {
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
    full_name: 'Conference Admin',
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

function memberRow(conferenceId: number) {
  return {
    member_id: 5,
    conference_id: conferenceId,
    current_status: 'Active',
    name: 'Grace',
    surname_name: 'Nkosi',
    profile_photo_path: null,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/members', () => {
  it('forces the conference filter for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET', query: { conference_id: '3' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { meta?: { total: number; per_page: number; page: number } } };
    expect(apiBody.data?.meta).toMatchObject({ total: 0, per_page: 25, page: 1 });
    const [sql, params] = vi.mocked(queryOne).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
    expect(params).toContain(7);
    expect(params).not.toContain(3);
  });

  it('passes filters for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersSuperadmin());
    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ member_id: 9, conference_name: 'Cape' }] as never);

    const res = mockRes();
    await membersHandler(mockReq({ method: 'GET', query: { conference_id: '3', search: 'grace', status: 'Active' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { members: unknown[] } };
    expect(apiBody.data && apiBody.data.members).toHaveLength(1);
    const [, countParams] = vi.mocked(queryOne).mock.calls[0];
    expect(countParams).toEqual(expect.arrayContaining(['%grace%', 3, 'Active']));
  });
});

describe('POST /api/members', () => {
  it('blocks viewers', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersViewer());
    const res = mockRes();
    await membersHandler(mockReq({ method: 'POST', body: { name: 'A', surname_name: 'B' } }), res);
    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('validates required names', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    const res = mockRes();
    await membersHandler(mockReq({ method: 'POST', body: { name: '', surname_name: 'Nkosi' } }), res);
    expect(res.statusCode).toBe(400);
    const apiBody = res.body as unknown as { error?: string };
    expect(apiBody.error).toBe('First name is required.');
  });

  it('creates a member and forces the admin conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    vi.mocked(execute).mockResolvedValue({ insertId: 55 } as never);

    const res = mockRes();
    await membersHandler(
      mockReq({
        method: 'POST',
        body: { name: 'Grace', surname_name: 'Nkosi', conference_id: 3, current_status: 'Active' },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { member_id: number; current_status: string } };
    expect(apiBody.data).toMatchObject({ member_id: 55, current_status: 'Active' });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[1]).toBe(7);
    expect(params[4]).toBe('Grace');
    expect(audit).toHaveBeenCalledWith('ADD_MEMBER', expect.anything(), membersConfAdmin(), expect.objectContaining({ member_id: 55 }));
  });
});

describe('/api/members/:id', () => {
  it('returns a member with deceased details and conference name', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    vi.mocked(queryOne)
      .mockResolvedValueOnce(memberRow(7) as never)
      .mockResolvedValueOnce(null as never)
      .mockResolvedValueOnce({ conference_name: 'Gauteng' } as never);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'GET', query: { id: '5' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { member?: { conference_name: string | null } } };
    expect(apiBody.data && apiBody.data.member && apiBody.data.member.conference_name).toBe('Gauteng');
    const deceasedBody = res.body as unknown as { data?: { deceased: unknown } };
    expect(deceasedBody.data && deceasedBody.data.deceased).toBeNull();
  });

  it('blocks a conference_admin from reading another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    vi.mocked(queryOne).mockResolvedValueOnce(memberRow(2) as never);

    const res = mockRes();
    await memberHandler(mockReq({ method: 'GET', query: { id: '5' } }), res);
    expect(res.statusCode).toBe(403);
  });

  it('returns 404 when the member is missing', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersSuperadmin());
    vi.mocked(queryOne).mockResolvedValueOnce(null as never);
    const res = mockRes();
    await memberHandler(mockReq({ method: 'PATCH', query: { id: '99' }, body: {} }), res);
    expect(res.statusCode).toBe(404);
  });

  it('updates a member and reports whether deceased details exist', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    vi.mocked(queryOne)
      .mockResolvedValueOnce(memberRow(7) as never)
      .mockResolvedValueOnce(null as never);
    vi.mocked(execute).mockResolvedValue({} as never);

    const res = mockRes();
    await memberHandler(
      mockReq({ method: 'PATCH', query: { id: '5' }, body: { name: 'Grace', surname_name: 'Nkosi', current_status: 'Active' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { member_id: number; current_status: string; has_deceased: boolean } };
    expect(apiBody.data).toMatchObject({ member_id: 5, current_status: 'Active', has_deceased: false });
    expect(audit).toHaveBeenCalledWith('UPDATE_MEMBER', expect.anything(), membersConfAdmin(), { member_id: 5 });
  });

  it('allows only superadmin to delete and soft-deletes the member', async () => {
    vi.mocked(requireAuth).mockResolvedValue(membersConfAdmin());
    vi.mocked(queryOne).mockResolvedValue(memberRow(7) as never);
    let res = mockRes();
    await memberHandler(mockReq({ method: 'DELETE', query: { id: '5' } }), res);
    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();

    vi.mocked(requireAuth).mockResolvedValue(membersSuperadmin());
    vi.mocked(softDelete).mockResolvedValue(true);
    res = mockRes();
    await memberHandler(mockReq({ method: 'DELETE', query: { id: '5' } }), res);
    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_members', 5, null, 1);
    expect(audit).toHaveBeenCalledWith('DELETE_MEMBER', expect.anything(), membersSuperadmin(), {
      member_id: 5,
      name: 'Grace Nkosi',
    });
  });
});
