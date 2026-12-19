// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import mediaHandler from '../../api/media';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/db.js')>();
  return {
    ...actual,
    dbConfigured: () => true,
    execute: vi.fn().mockResolvedValue({ insertId: 1 }),
    query: vi.fn().mockResolvedValue([]),
    queryOne: vi.fn(),
  };
});
vi.mock('../../api/_lib/audit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/audit.js')>();
  return { ...actual, audit: vi.fn() };
});
vi.mock('../../api/_lib/softDelete.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/softDelete.js')>();
  return { ...actual, softDelete: vi.fn(), restoreDeleted: vi.fn() };
});
vi.mock('../../api/_lib/auth.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/_lib/auth.js')>();
  return { ...actual, requireAuth: vi.fn() };
});

const baseUser: SessionUser = {
  user_id: 2,
  username: 'conf',
  role: 'conference_admin',
  full_name: 'Conference Admin',
  email: null,
  conference_id: 7,
  must_change_password: false,
};

const superadmin: SessionUser = {
  user_id: 1,
  username: 'superadmin',
  role: 'superadmin',
  full_name: null,
  email: null,
  conference_id: null,
  must_change_password: false,
};

const viewer: SessionUser = {
  user_id: 3,
  username: 'viewer',
  role: 'viewer',
  full_name: null,
  email: null,
  conference_id: null,
  must_change_password: false,
};

const validBody = {
  member_id: 2,
  title: 'Photo',
  media_type: 'image',
  file_path: 'https://example.blob.vercel-storage.com/photo.jpg',
  file_size_bytes: 2048,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/media', () => {
  it('returns media scoped to the conference for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query)
      .mockResolvedValueOnce([{ media_id: 1, title: 'Photo' }] as never)
      .mockResolvedValueOnce([{ category: 'Church' }] as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'GET', url: '/api/media', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { media: unknown[]; categories: string[] } };
    expect(body.data?.media).toHaveLength(1);
    expect(body.data?.categories).toEqual(['Church']);
    const [sql, params] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
    expect(params).toEqual(expect.arrayContaining([7]));
  });
});

describe('POST /api/media', () => {
  it('saves media metadata for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ member_id: 2, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 4 } as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'POST', url: '/api/media', body: validBody }), res);

    expect(res.statusCode).toBe(201);
    const body = res.body as unknown as { data?: { media_id: number } };
    expect(body.data).toMatchObject({ media_id: 4 });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[0]).toBe(2);
    expect(params[2]).toBe('image');
    expect(audit).toHaveBeenCalledWith('ADD_MEDIA', expect.anything(), baseUser, {
      member_id: 2,
      type: 'image',
    });
  });

  it('rejects a media item with no title', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);

    const res = mockRes();
    await mediaHandler(
      mockReq({ method: 'POST', url: '/api/media', body: { ...validBody, title: '' } }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks viewers from saving media', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'POST', url: '/api/media', body: validBody }), res);

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/media/:id', () => {
  it('soft deletes media for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue({
      media_id: 2,
      member_id: 1,
      file_path: 'https://example.blob.vercel-storage.com/photo.jpg',
      conference_id: null,
    } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'DELETE', url: '/api/media/2' }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith(
      'mg_media',
      2,
      'https://example.blob.vercel-storage.com/photo.jpg',
      1,
    );
    expect(audit).toHaveBeenCalledWith('DELETE_MEDIA', expect.anything(), superadmin, { media_id: 2 });
  });

  it('blocks conference_admin from deleting another conference media', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({
      media_id: 2,
      member_id: 1,
      file_path: 'https://example.blob.vercel-storage.com/photo.jpg',
      conference_id: 4,
    } as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'DELETE', url: '/api/media/2' }), res);

    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });

  it('returns 404 when the media item is not found', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await mediaHandler(mockReq({ method: 'DELETE', url: '/api/media/99' }), res);

    expect(res.statusCode).toBe(404);
  });
});
