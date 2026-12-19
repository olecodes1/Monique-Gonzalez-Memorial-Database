// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import uploadHandler from '../../api/upload-users';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/auth.js', () => ({
  requireAuth: vi.fn(),
}));

const superadmin: SessionUser = {
  user_id: 1,
  username: 'superadmin',
  role: 'superadmin',
  full_name: null,
  email: null,
  conference_id: null,
  must_change_password: false,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /api/upload', () => {
  it('only allows POST', async () => {
    const res = mockRes();
    await uploadHandler(mockReq({ method: 'GET' }), res);
    expect(res.statusCode).toBe(405);
    expect(res.body).toMatchObject({ error: 'Method not allowed.' });
  });

  it('blocks non-staff uploads', async () => {
    const viewer: SessionUser = { ...superadmin, role: 'viewer' };
    vi.mocked(requireAuth).mockResolvedValue(viewer);

    const res = mockRes();
    await uploadHandler(mockReq({ method: 'POST', body: {} }), res);
    expect(res.statusCode).toBe(405);
    expect(res.body).toMatchObject({ error: 'Method not allowed.' });
  });
});
