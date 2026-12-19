// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import reportHandler from '../../api/deceased';
import recycleHandler from '../../api/recycle-bin';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { query, queryOne } from '../../api/_lib/db';
import { restoreDeleted } from '../../api/_lib/softDelete';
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

const confAdmin: SessionUser = {
  user_id: 2,
  username: 'conf',
  role: 'conference_admin',
  full_name: 'Conference Admin',
  email: null,
  conference_id: 7,
  must_change_password: false,
};
const superadmin: SessionUser = { ...confAdmin, user_id: 1, username: 'superadmin', role: 'superadmin', conference_id: null };

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/reports/memorial', () => {
  it('scopes conference_admin, defaults status to Yes and does not audit a plain view', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await reportHandler(mockReq({ method: 'GET', query: { view: 'report', year: '2025', conference_id: '3' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { filters?: { year: number; conference_id: number; status: string } } };
    expect(apiBody.data?.filters).toMatchObject({ year: 2025, conference_id: 7, status: 'Yes' });
    const [sql, params] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('d.memorial_year = ?');
    expect(params).toEqual(expect.arrayContaining([2025, 7, 'Yes']));
    expect(params).not.toContain(3);
    expect(audit).not.toHaveBeenCalled();
  });

  it('audits EXPORT_MEMORIAL when export=1', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(query)
      .mockResolvedValueOnce([{ member_id: 5 }] as never)
      .mockResolvedValueOnce([{ conference_id: 1, conference_name: 'Cape' }] as never)
      .mockResolvedValueOnce([{ memorial_year: 2026 }] as never);

    const res = mockRes();
    await reportHandler(mockReq({ method: 'GET', query: { view: 'report', year: '2026', export: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const recordsBody = res.body as unknown as { data?: { records: unknown[]; years: number[] } };
    expect(recordsBody.data && recordsBody.data.records).toHaveLength(1);
    const yearsBody = res.body as unknown as { data?: { years: number[]; records: unknown[] } };
    expect(yearsBody.data?.years).toEqual([2026]);
    expect(audit).toHaveBeenCalledWith('EXPORT_MEMORIAL', expect.anything(), superadmin, {
      year: 2026,
      conference_id: null,
      count: 1,
    });
  });
});

describe('/api/recycle-bin', () => {
  it('lists soft-deleted items with pagination', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ deleted_id: 3, entity_table: 'mg_members' }] as never);

    const res = mockRes();
    await recycleHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const itemsBody = res.body as unknown as { data?: { items: unknown[]; meta?: { total: number; page: number; per_page: number } } };
    expect(itemsBody.data && itemsBody.data.items).toHaveLength(1);
    const metaBody = res.body as unknown as { data?: { meta?: { total: number; page: number; per_page: number } } };
    expect(metaBody.data?.meta).toMatchObject({ total: 1, page: 1, per_page: 25 });
  });

  it('restores an item and audits RESTORE_ITEM', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(restoreDeleted).mockResolvedValue(true);

    const res = mockRes();
    await recycleHandler(mockReq({ method: 'POST', body: { deleted_id: 3 } }), res);

    expect(res.statusCode).toBe(200);
    expect(restoreDeleted).toHaveBeenCalledWith(3);
    expect(audit).toHaveBeenCalledWith('RESTORE_ITEM', expect.anything(), superadmin, { deleted_id: 3 });
  });

  it('returns 404 when the item is already restored and 400 for bad input', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(restoreDeleted).mockResolvedValue(false);

    let res = mockRes();
    await recycleHandler(mockReq({ method: 'POST', body: { deleted_id: 3 } }), res);
    expect(res.statusCode).toBe(404);

    res = mockRes();
    await recycleHandler(mockReq({ method: 'POST', body: {} }), res);
    expect(res.statusCode).toBe(400);
  });
});
