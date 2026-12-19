// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import mediaHandler from '../../api/media';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    dbConfigured: () => true,
    execute: vi.fn().mockResolvedValue({ insertId: 1 }),
    query: vi.fn().mockResolvedValue([]),
    queryOne: vi.fn(),
  };
});
vi.mock('../../api/_lib/audit.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, audit: vi.fn() };
});
vi.mock('../../api/_lib/softDelete.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, softDelete: vi.fn(), restoreDeleted: vi.fn() };
});
vi.mock('../../api/_lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal();
  const authMock = { requireAuth: vi.fn(), normalizeHash: (h: string) => h };
  return { ...actual, ...authMock };
});

function mediaConfAdmin(): SessionUser {
  return {
    user_id: 2,
    username: 'conf',
    role: 'conference_admin',
    full_name: 'Conference Admin',
    email: null,
    conference_id: 7,
    must_change_password: false,
  };
}

function mediaSuperadmin(): SessionUser {
  return {
    user_id: 1,
    username: 'superadmin',
    role: 'superadmin',
    full_name: 'Conference Admin',
    email: null,
    conference_id: null,
    must_change_password: false,
  };
}

function mediaViewer(): SessionUser {
  return {
    user_id: 3,
    username: 'viewer',
    role: 'viewer',
    full_name: null,
    email: null,
    conference_id: null,
    must_change_password: false,
  };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/media', () => {
  it('lists media for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(mediaSuperadmin());
    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ media_id: 1, title: 'Photo' }] as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { media: unknown[] } };
    expect(apiBody.data && apiBody.data.media).toHaveLength(1);
  });

  it('scopes conference_admin to their conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(mediaConfAdmin());
    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'GET', query: { member_id: '4' } }), res);

    expect(res.statusCode).toBe(200);
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
  });
});

describe('POST /api/media', () => {
  it('blocks viewers', async () => {
    vi.mocked(requireAuth).mockResolvedValue(mediaViewer());
    const res = mockRes();
    await mediaHandler(
      mockReq({
        method: 'POST',
        body: { member_id: 5, title: 'Photo', media_type: 'image', file_path: 'https://example.com/file.jpg', file_size_bytes: 100 },
      }),
      res,
    );
    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('creates media for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(mediaConfAdmin());
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 8 } as never);

    const res = mockRes();
    await mediaHandler(
      mockReq({
        method: 'POST',
        body: { member_id: 5, title: 'Photo', media_type: 'image', file_path: 'https://example.com/file.jpg', file_size_bytes: 100 },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { media_id: number } };
    expect(apiBody.data).toMatchObject({ media_id: 8 });
    expect(audit).toHaveBeenCalledWith('ADD_MEDIA', expect.anything(), mediaConfAdmin(), { member_id: 5, type: 'image' });
  });
});

describe('DELETE /api/media/:id', () => {
  it('blocks conference_admin from another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(mediaConfAdmin());
    vi.mocked(queryOne).mockResolvedValueOnce({ media_id: 1, member_id: 5, file_path: 'https://example.com/file.jpg', conference_id: 2 } as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'DELETE', query: { id: '1' } }), res);
    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });

  it('soft-deletes media for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(mediaSuperadmin());
    vi.mocked(queryOne).mockResolvedValueOnce({ media_id: 1, member_id: 5, file_path: 'https://example.com/file.jpg', conference_id: null } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'DELETE', query: { id: '1' } }), res);
    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_media', 1, 'https://example.com/file.jpg', 1);
    expect(audit).toHaveBeenCalledWith('DELETE_MEDIA', expect.anything(), mediaSuperadmin(), { media_id: 1 });
  });
});
