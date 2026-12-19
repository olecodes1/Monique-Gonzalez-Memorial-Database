// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/members/[id]/deceased';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, queryOne } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
}));
vi.mock('../../api/_lib/audit.js', () => ({ audit: vi.fn() }));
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

const baseBody = {
  date_of_passing: '2026-01-05',
  place_of_passing: 'Johannesburg',
  memorial_year: 2026,
  tribute_summary: 'A faithful servant.',
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('PUT /api/members/:id/deceased', () => {
  it('requires a valid date of passing', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never);
    const res = mockRes();
    await handler(mockReq({ method: 'PUT', query: { id: '5' }, body: { ...baseBody, date_of_passing: '2026-02-30' } }), res);
    expect(res.statusCode).toBe(400);
    const body = res.body as unknown as { error?: string };
    expect(body.error).toBe('Date of Passing must be a valid date (YYYY-MM-DD).');
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks a conference_admin from another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 5, conference_id: 2 } as never);
    const res = mockRes();
    await handler(mockReq({ method: 'PUT', query: { id: '5' }, body: baseBody }), res);
    expect(res.statusCode).toBe(403);
  });

  it('forces Pending for conference_admin and inserts details', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(queryOne)
      .mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never)
      .mockResolvedValueOnce(null as never);
    vi.mocked(execute).mockResolvedValue({} as never);

    const res = mockRes();
    await handler(
      mockReq({ method: 'PUT', query: { id: '5' }, body: { ...baseBody, included_in_service: 'Yes' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { member_id: number; updated: boolean; included_in_service: string } };
    expect(body.data).toMatchObject({ member_id: 5, updated: false, included_in_service: 'Pending' });
    const insert = vi.mocked(execute).mock.calls.find(([sql]) => String(sql).startsWith('INSERT INTO mg_deceased_details'));
    expect(insert).toBeTruthy();
    const params = insert![1] as unknown[];
    expect(params[12]).toBe('Pending');
    expect(params[13]).toBe(5);
    expect(audit).toHaveBeenCalledWith('MARK_DECEASED', expect.anything(), confAdmin, { member_id: 5 });
    expect(vi.mocked(execute).mock.calls.some(([sql]) => String(sql).includes("current_status='Deceased'"))).toBe(true);
  });

  it('lets superadmin set Yes and updates an existing record', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne)
      .mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never)
      .mockResolvedValueOnce({ detail_id: 11 } as never);
    vi.mocked(execute).mockResolvedValue({} as never);

    const res = mockRes();
    await handler(
      mockReq({ method: 'PUT', query: { id: '5' }, body: { ...baseBody, included_in_service: 'Yes' } }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { updated: boolean; included_in_service: string } };
    expect(body.data).toMatchObject({ updated: true, included_in_service: 'Yes' });
    expect(vi.mocked(execute).mock.calls.some(([sql]) => String(sql).startsWith('UPDATE mg_deceased_details'))).toBe(true);
    expect(audit).toHaveBeenCalledWith('UPDATE_DECEASED', expect.anything(), superadmin, { member_id: 5 });
  });
});
