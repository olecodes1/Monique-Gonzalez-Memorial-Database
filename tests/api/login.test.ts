// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import handler from '../../api/auth';
import { audit } from '../../api/_lib/audit';
import { execute, queryOne } from '../../api/_lib/db';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
}));
vi.mock('../../api/_lib/audit.js', () => ({ audit: vi.fn() }));

const HASH = bcrypt.hashSync('Secret@123', 4);

const userRow = {
  user_id: 1,
  username: 'superadmin',
  password_hash: HASH,
  role: 'superadmin',
  full_name: 'System Administrator',
  email: 'admin@19edypd.org',
  conference_id: null,
  must_change_password: 1,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /api/auth/login', () => {
  it('rejects a non-POST method', async () => {
    const res = mockRes();
    await handler(mockReq({ method: 'GET', url: '/api/auth/login' }), res);
    expect(res.statusCode).toBe(405);
  });

  it('requires username and password', async () => {
    const res = mockRes();
    await handler(
      mockReq({ method: 'POST', url: '/api/auth/login', body: { username: 'superadmin', password: '' } }),
      res,
    );
    expect(res.statusCode).toBe(400);
    const body = res.body as unknown as { error?: string };
    expect(body.error).toBe('Please enter your username and password.');
  });

  it('locks out after 5 failed attempts from the same IP', async () => {
    vi.mocked(queryOne).mockResolvedValueOnce({ c: 5 } as never);
    const res = mockRes();
    await handler(
      mockReq({ method: 'POST', url: '/api/auth/login', body: { username: 'superadmin', password: 'x' } }),
      res,
    );
    expect(res.statusCode).toBe(429);
    const body = res.body as unknown as { error?: string };
    expect(body.error).toContain('Too many failed attempts');
    expect(audit).toHaveBeenCalledWith(
      'LOGIN_FAILED',
      expect.anything(),
      null,
      expect.objectContaining({ reason: 'rate_limited' }),
    );
  });

  it('rejects a wrong password and records the attempt', async () => {
    vi.mocked(queryOne)
      .mockResolvedValueOnce({ c: 0 } as never)
      .mockResolvedValueOnce(userRow as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 0 } as never);

    const res = mockRes();
    await handler(
      mockReq({ method: 'POST', url: '/api/auth/login', body: { username: 'superadmin', password: 'wrong' } }),
      res,
    );

    expect(res.statusCode).toBe(401);
    const body = res.body as unknown as { error?: string };
    expect(body.error).toBe('Invalid username or password. Please try again.');
    expect(String(vi.mocked(execute).mock.calls[0][0])).toContain('INSERT INTO mg_login_attempts');
    expect(audit).toHaveBeenCalledWith('LOGIN_FAILED', expect.anything(), null, { username: 'superadmin' });
  });

  it('signs in, creates a session cookie and audits LOGIN', async () => {
    vi.mocked(queryOne)
      .mockResolvedValueOnce({ c: 0 } as never)
      .mockResolvedValueOnce(userRow as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 0 } as never);

    const res = mockRes();
    await handler(
      mockReq({
        method: 'POST',
        url: '/api/auth/login',
        body: { username: 'superadmin', password: 'Secret@123' },
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as {
      data?: { user?: { user_id: number; username: string; role: string; must_change_password: boolean } };
    };
    expect(body.data?.user).toMatchObject({
      user_id: 1,
      username: 'superadmin',
      role: 'superadmin',
      must_change_password: true,
    });
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('mg_sess=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    const sessionInsert = vi.mocked(execute).mock.calls.find(([sql]) =>
      String(sql).includes('INSERT INTO mg_sessions'),
    );
    expect(sessionInsert).toBeTruthy();
    expect(audit).toHaveBeenCalledWith(
      'LOGIN',
      expect.anything(),
      expect.objectContaining({ username: 'superadmin' }),
      { username: 'superadmin' },
    );
  });
});
