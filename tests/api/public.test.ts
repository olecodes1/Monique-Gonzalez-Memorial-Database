// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import publicHandler from '../../api/public';
import { query } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
});

const rows = [
  { detail_id: 1, member_id: 10, name: 'Grace', surname_name: 'Nkosi', included_in_service: 'Yes' },
  { detail_id: 2, member_id: 11, name: 'John', surname_name: 'Dube', included_in_service: 'Pending' },
];

describe('GET /api/public', () => {
  it('returns an empty rotator when there are no rows', async () => {
    vi.mocked(query).mockResolvedValue([] as never);
    const res = mockRes();
    await publicHandler(mockReq({ method: 'GET', url: '/api/public' }), res);
    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as {
      data?: { slides: unknown[]; total: number; step: number; index: number; slide: unknown };
    };
    expect(body.data).toMatchObject({ slides: [], total: 0, step: 0, index: -1, slide: null });
  });

  it('returns the slide for the requested step using the s parameter', async () => {
    vi.mocked(query).mockResolvedValue(rows as never);
    const res = mockRes();
    await publicHandler(mockReq({ method: 'GET', url: '/api/public/rotator', query: { s: '1' } }), res);
    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as {
      data?: { total: number; index: number; slide?: { member_id: number } };
    };
    expect(body.data?.total).toBe(2);
    expect(body.data?.index).toBe(1);
    expect(body.data?.slide?.member_id).toBe(11);
  });

  it('wraps the step around the total number of slides', async () => {
    vi.mocked(query).mockResolvedValue(rows as never);
    const res = mockRes();
    await publicHandler(mockReq({ method: 'GET', url: '/api/public/rotator', query: { step: '5' } }), res);
    const body = res.body as unknown as { data?: { index: number; slide?: { member_id: number } } };
    expect(body.data?.index).toBe(1);
    expect(body.data?.slide?.member_id).toBe(11);
  });

  it('rejects unsupported methods', async () => {
    const res = mockRes();
    await publicHandler(mockReq({ method: 'DELETE', url: '/api/public' }), res);
    expect(res.statusCode).toBe(405);
  });
});
