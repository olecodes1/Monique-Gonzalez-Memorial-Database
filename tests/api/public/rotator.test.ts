// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import rotatorHandler from '../../../api/public/rotator.js';
import { mockReq, mockRes } from '../../../tests/helpers/http.js';

vi.mock('../../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
}));

describe('api/public/rotator', () => {
  it('returns 405 for unsupported methods', async () => {
    const res = mockRes();
    await rotatorHandler(mockReq({ method: 'POST' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('returns an empty rotator when there are no deceased details', async () => {
    const res = mockRes();
    await rotatorHandler(mockReq({ method: 'GET' }), res);
    expect(res.statusCode).toBe(200);

    const outer = res.body && typeof res.body === 'object' ? (res.body as Record<string, unknown>) : null;
    const payload = outer && 'data' in outer ? (outer.data as Record<string, unknown>) : null;

    expect(payload && 'slides' in payload ? payload.slides : undefined).toEqual([]);
    expect(payload && 'total' in payload ? payload.total : undefined).toBe(0);
    expect(payload && 'index' in payload ? payload.index : undefined).toBe(-1);
  });
});