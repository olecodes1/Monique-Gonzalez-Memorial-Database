// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import usersHandler from '../../api/users.js';
import { mockReq } from '../helpers/http.js';

vi.mock('../../api/_lib/db.js', () => {
  return {
    dbConfigured: () => true,
    query: vi.fn().mockResolvedValue([]),
    queryOne: vi.fn(),
    execute: vi.fn().mockResolvedValue({ insertId: 1 }),
  };
});

vi.mock('../../api/_lib/audit.js', () => ({ audit: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../api/_lib/auth.js', () => ({
  requireAuth: vi.fn().mockResolvedValue({
    user_id: 1,
    username: 'superadmin',
    role: 'superadmin',
    full_name: 'System Administrator',
    email: 'admin@19edypd.org',
    conference_id: null,
    must_change_password: false,
  }),
  normalizeHash: (h: string) => h,
}));

function mockRes(): Parameters<typeof usersHandler>[1] {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string | string[]>,
    body: undefined,
    setHeader(_k: string, _v: string | string[]): Parameters<typeof usersHandler>[1] {
      return res as unknown as Parameters<typeof usersHandler>[1];
    },
    getHeader(_k: string): string | string[] | undefined { return undefined; },
    end(_chunk?: string): Parameters<typeof usersHandler>[1] {
      return res as unknown as Parameters<typeof usersHandler>[1];
    },
  } as unknown as Parameters<typeof usersHandler>[1];
  return res;
}

describe('api/users', () => {
  it('returns 405 for unsupported methods', async () => {
    const res = mockRes();
    await usersHandler(mockReq({ method: 'DELETE' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('creates a user when superadmin posts valid data', async () => {
    const res = mockRes();
    await usersHandler(
      mockReq({ method: 'POST', body: { username: 'newadmin', password: 'GeneratedSecret@123', role: 'superadmin' } }),
      res
    );
    expect(res.statusCode).toBe(201);
  });
});