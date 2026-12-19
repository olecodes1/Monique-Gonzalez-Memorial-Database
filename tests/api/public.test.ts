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

describe('GET /api/public', () => {
  it('returns public site info', async () => {
    const res = mockRes();
    await publicHandler(mockReq({ method: 'GET' }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ name: 'Monique Gonzalez Memorial', public: true });
  });
});

describe('GET /api/public/rotator', () => {
  it('returns an empty rotator when there are no rows', async () => {
    const res = mockRes();
    await publicHandler(mockReq({ method: 'GET', query: { step: '0' } }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ slides: [], total: 0, step: 0, index: -1 });
  });
});
