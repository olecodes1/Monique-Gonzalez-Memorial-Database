// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import usersHandler from '../../api/upload';
import { audit } from '../../api/_lib/audit';
import { execute, query, queryOne } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
}));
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

describe('api/users', () => {
  it('returns 405 for unsupported methods', async () => {
    const res = mockRes();
    await usersHandler(mockReq({ method: 'DELETE', url: '/api/users' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('lists users for superadmin', async () => {
    vi.mocked(query).mockResolvedValue([
      {
        user_id: 1,
        username: 'superadmin',
        role: 'superadmin',
        full_name: 'System Administrator',
        email: null,
        conference_id: null,
        must_change_password: 1,
        created_at: '2026-12-19T00:00:00.000Z',
      },
    ] as never);

    const res = mockRes();
    await usersHandler(mockReq({ method: 'GET', url: '/api/users' }), res);

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as {
      data?: { users: Array<{ username: string; must_change_password: boolean }> };
    };
    expect(body.data?.users).toHaveLength(1);
    expect(body.data?.users[0]).toMatchObject({ username: 'superadmin', must_change_password: true });
  });

  it('creates a user when superadmin posts valid data', async () => {
    vi.mocked(queryOne).mockResolvedValue(null as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 7 } as never);

    const res = mockRes();
    await usersHandler(
      mockReq({
        method: 'POST',
        url: '/api/users',
        body: { username: 'newadmin', password: 'GeneratedSecret@123', role: 'superadmin' },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const body = res.body as unknown as {
      data?: { user_id: number; username: string; must_change_password: boolean };
    };
    expect(body.data).toMatchObject({ user_id: 7, username: 'newadmin', must_change_password: true });
    expect(audit).toHaveBeenCalledWith('ADD_USER', expect.anything(), expect.anything(), {
      user_id: 7,
      username: 'newadmin',
      role: 'superadmin',
    });
  });

  it('rejects a duplicate username or short password', async () => {
    vi.mocked(queryOne).mockResolvedValue({ user_id: 2 } as never);

    const res = mockRes();
    await usersHandler(
      mockReq({
        method: 'POST',
        url: '/api/users',
        body: { username: 'existing', password: 'short', role: 'superadmin' },
      }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
});
