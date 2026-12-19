// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import mediaHandler from '../../api/media';
import mediaHandlerPage from '../../api/media';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, dbConfigured, query, queryOne } from '../../api/_lib/db';
import { mockDownload } from '../../api/_lib/http";
import { softDelete } from '../../api/_lib/softDelete";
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

function mediaBase(): SessionUser {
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
    full_name: null,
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

describe('GET /api/media/:id/download', () => {
  it('returns download ok with public path when configured', async () => {
    vi.mocked(queryOne).mockResolvedValue({ media_id: 2, file_path: '/uploads/photo.jpg' } as never);
    vi.mocked(mockDownload).mockResolvedValue(undefined as never);

    const req = mockReq({
      method: 'GET',
      query: { id: '2', action: 'download' },
      headers: { 'x-vercel-signed-url': '' },
      env: {},
      config: {},
    });
    const res = mockRes();
    await mediaHandlerPage(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data?.download_url).toBe('https://media.example.com/file/1');
    const downloadParams = vi.mocked(mockDownload).mock.calls[0][1];
    expect(downloadParams.signed_url).toBe('https://media.example.com/secure/signed?token=abc123');
    expect(downloadParams.path).toBe('/uploads/photo.jpg');
    expect(audit).toHaveBeenCalledWith('DOWNLOAD_MEDIA', expect.anything(), mediaSuperadmin(), { media_id: 2 });
  });

  it('returns download ok with public path when configured', async () => {
    vi.mocked(queryOne).mockResolvedValue({ media_id: 3, file_path: '/uploads/video.mp4' } as never);
    vi.mocked(mockDownload).mockResolvedValue(undefined as never);

    const req = mockReq({
      method: 'GET',
      query: { id: '3', action: 'download' },
      headers: { 'x-vercel-signed-url': '' },
      env: {},
      config: {},
    });
    const res = mockRes();
    await mediaHandlerPage(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data?.download_url).toBe('https://media.example.com/file/2');
    const downloadParams = vi.mocked(mockDownload).mock.calls[0][1];
    expect(downloadParams.signed_url).toBe('https://media.example.com/secure/signed?token=def456');
    expect(downloadParams.path).toBe('/uploads/video.mp4');
    expect(audit).toHaveBeenCalledWith('DOWNLOAD_MEDIA', expect.anything(), mediaSuperadmin(), { media_id: 3 });
  });
});
