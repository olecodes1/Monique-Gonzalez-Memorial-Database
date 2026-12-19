// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import tributesHandler from '../../api/tributes';
import tributeHandler from '../../api/tributes';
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

function tributesBase(): SessionUser {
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

function tributesSuperadmin(): SessionUser {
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

function tributesViewer(): SessionUser {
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

describe('GET /api/tributes', () => {
  it('shows only approved tributes to viewers', async () => {
    vi.mocked(requireAuth).mockResolvedValue(tributesViewer());
    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET', query: { approved: '0' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { meta?: { per_page: number } } };
    expect(apiBody.data?.meta?.per_page).toBe(20);
    const [sql] = vi.mocked(queryOne).mock.calls[0];
    expect(String(sql)).toContain('t.is_approved = 1');
  });
});

describe('POST /api/tributes', () => {
  it('keeps a conference_admin tribute pending', async () => {
    vi.mocked(requireAuth).mockResolvedValue(tributesBase());
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 21 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST',
        body: { member_id: 5, submitted_by_name: 'Friend', tribute_text: 'Remembered with love.' },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { tribute_id: number; is_approved: boolean } };
    expect(apiBody.data).toMatchObject({ tribute_id: 21, is_approved: false });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[6]).toBe(0);
    expect(audit).toHaveBeenCalledWith('ADD_TRIBUTE', expect.anything(), tributesBase(), { member_id: 5 });
  });

  it('rejects tributes that are too long', async () => {
    vi.mocked(requireAuth).mockResolvedValue(tributesBase());
    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'POST', body: { member_id: 5, submitted_by_name: 'A', tribute_text: 'x'.repeat(3001) } }),
      res,
    );
    expect(res.statusCode).toBe(400);
  });
});

describe('PATCH /api/tributes/:id', () => {
  it('approves a tribute', async () => {
    vi.mocked(requireAuth).mockResolvedValue(tributesSuperadmin());
    vi.mocked(queryOne).mockResolvedValueOnce({ tribute_id: 9, member_id: 5 } as never);
    vi.mocked(execute).mockResolvedValue({} as never);

    const res = mockRes();
    await tributeHandler(mockReq({ method: 'PATCH', query: { id: '9' }, body: { action: 'approve' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { is_approved: boolean } };
    expect(apiBody.data?.is_approved).toBe(true);
    expect(vi.mocked(execute).mock.calls[0][0]).toContain('UPDATE mg_tributes SET is_approved = 1');
    expect(audit).toHaveBeenCalledWith('APPROVE_TRIBUTE', expect.anything(), tributesSuperadmin(), { tribute_id: 9 });
  });

  it('rejects a tribute with a soft delete', async () => {
    vi.mocked(requireAuth).mockResolvedValue(tributesSuperadmin());
    vi.mocked(queryOne).mockResolvedValueOnce({ tribute_id: 9, member_id: 5 } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await tributeHandler(mockReq({ method: 'PATCH', query: { id: '9' }, body: { action: 'reject' } }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_tributes', 9, null, 1);
    expect(audit).toHaveBeenCalledWith('REJECT_TRIBUTE', expect.anything(), tributesSuperadmin(), { tribute_id: 9 });
  });
});
