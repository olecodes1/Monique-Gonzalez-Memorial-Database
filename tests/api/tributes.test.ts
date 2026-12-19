// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import tributesHandler from '../../api/tributes/index';
import tributeHandler from '../../api/tributes/[id]';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
}));
vi.mock('../../api/_lib/audit.js', () => ({ audit: vi.fn() }));
vi.mock('../../api/_lib/softDelete.js', () => ({ softDelete: vi.fn(), restoreDeleted: vi.fn() }));
vi.mock('../../api/_lib/auth.js', () => ({
  requireAuth: vi.fn(),
  normalizeHash: (h: string) => h,
}));

const base: SessionUser = {
  user_id: 2,
  username: 'conf',
  role: 'conference_admin',
  full_name: 'Conference Admin',
  email: null,
  conference_id: 7,
  must_change_password: false,
};
const superadmin: SessionUser = { ...base, user_id: 1, username: 'superadmin', role: 'superadmin', conference_id: null };
const viewer: SessionUser = { ...base, user_id: 3, username: 'viewer', role: 'viewer', conference_id: null };

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/tributes', () => {
  it('shows only approved tributes to viewers', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);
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

  it('lists all tributes for one member (up to 100 on the profile)', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ tribute_id: 1 }] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET', query: { member_id: '5' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { meta?: { per_page: number } } };
    expect(apiBody.data?.meta?.per_page).toBe(100);
    const [sql, params] = vi.mocked(queryOne).mock.calls[0];
    expect(String(sql)).toContain('t.member_id = ?');
    expect(params).toEqual([5]);
  });
});

describe('POST /api/tributes', () => {
  it('keeps a conference_admin tribute pending', async () => {
    vi.mocked(requireAuth).mockResolvedValue(base);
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
    expect(audit).toHaveBeenCalledWith('ADD_TRIBUTE', expect.anything(), base, { member_id: 5 });
  });

  it('auto-approves a superadmin tribute', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 22 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({ method: 'POST', body: { member_id: 5, submitted_by_name: 'Admin', tribute_text: 'A life well lived.' } }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { is_approved: boolean } };
    expect(apiBody.data?.is_approved).toBe(true);
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[6]).toBe(1);
  });

  it('rejects tributes that are too long', async () => {
    vi.mocked(requireAuth).mockResolvedValue(base);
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
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ tribute_id: 9, member_id: 5 } as never);
    vi.mocked(execute).mockResolvedValue({} as never);

    const res = mockRes();
    await tributeHandler(mockReq({ method: 'PATCH', query: { id: '9' }, body: { action: 'approve' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { is_approved: boolean } };
    expect(apiBody.data?.is_approved).toBe(true);
    expect(vi.mocked(execute).mock.calls[0][0]).toContain('UPDATE mg_tributes SET is_approved = 1');
    expect(audit).toHaveBeenCalledWith('APPROVE_TRIBUTE', expect.anything(), superadmin, { tribute_id: 9 });
  });

  it('rejects a tribute with a soft delete', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ tribute_id: 9, member_id: 5 } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await tributeHandler(mockReq({ method: 'PATCH', query: { id: '9' }, body: { action: 'reject' } }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_tributes', 9, null, 1);
    expect(audit).toHaveBeenCalledWith('REJECT_TRIBUTE', expect.anything(), superadmin, { tribute_id: 9 });
  });

  it('returns 400 for an unknown action and 404 for a missing tribute', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ tribute_id: 9, member_id: 5 } as never);
    let res = mockRes();
    await tributeHandler(mockReq({ method: 'PATCH', query: { id: '9' }, body: { action: 'delete' } }), res);
    expect(res.statusCode).toBe(400);

    vi.mocked(queryOne).mockResolvedValueOnce(null as never);
    res = mockRes();
    await tributeHandler(mockReq({ method: 'DELETE', query: { id: '99' } }), res);
    expect(res.statusCode).toBe(404);
  });
});
