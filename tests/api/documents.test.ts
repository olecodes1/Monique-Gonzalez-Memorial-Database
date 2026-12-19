// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import documentsHandler from '../../api/documents';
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
  member_id: 3,
  title: 'Eulogy Transcript',
  document_type: 'obituary',
  file_path: 'https://example.blob.vercel-storage.com/eulogy.pdf',
  file_size_bytes: 1024,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/documents', () => {
  it('scopes documents to the conference for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(query).mockResolvedValue([{ document_id: 1, title: 'Tribute Document' }] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', url: '/api/documents' }), res);

    expect(res.statusCode).toBe(200);
    const body = res.body as unknown as { data?: { documents: unknown[] } };
    expect(body.data?.documents).toHaveLength(1);
    const [sql, params] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
    expect(params).toEqual([7]);
  });

  it('lists all documents for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(query).mockResolvedValue([{ document_id: 2, title: 'Global Document' }] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', url: '/api/documents' }), res);

    expect(res.statusCode).toBe(200);
    const [sql, params] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).not.toContain('m.conference_id = ?');
    expect(params).toEqual([]);
  });
});

describe('POST /api/documents', () => {
  it('creates a document for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ member_id: 3, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 5 } as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'POST', url: '/api/documents', body: validBody }), res);

    expect(res.statusCode).toBe(201);
    const body = res.body as unknown as { data?: { document_id: number } };
    expect(body.data).toMatchObject({ document_id: 5 });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[0]).toBe(3);
    expect(params[1]).toBe('obituary');
    expect(audit).toHaveBeenCalledWith('ADD_DOCUMENT', expect.anything(), baseUser, {
      member_id: 3,
      type: 'obituary',
    });
  });

  it('returns 400 when the title is missing', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);

    const res = mockRes();
    await documentsHandler(
      mockReq({ method: 'POST', url: '/api/documents', body: { ...validBody, title: '' } }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects a non-PDF type value', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);

    const res = mockRes();
    await documentsHandler(
      mockReq({ method: 'POST', url: '/api/documents', body: { ...validBody, document_type: 'tribute' } }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks viewers from creating documents', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'POST', url: '/api/documents', body: validBody }), res);

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks a document for a member of another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ member_id: 3, conference_id: 9 } as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'POST', url: '/api/documents', body: validBody }), res);

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/documents/:id', () => {
  it('removes a document for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({
      document_id: 5,
      member_id: 3,
      file_path: 'https://example.blob.vercel-storage.com/eulogy.pdf',
      conference_id: 7,
    } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'DELETE', url: '/api/documents/5' }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith(
      'mg_documents',
      5,
      'https://example.blob.vercel-storage.com/eulogy.pdf',
      2,
    );
    expect(audit).toHaveBeenCalledWith('DELETE_DOCUMENT', expect.anything(), baseUser, { document_id: 5 });
  });

  it('blocks removal when the document belongs to another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(baseUser);
    vi.mocked(queryOne).mockResolvedValue({ document_id: 5, conference_id: 9 } as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'DELETE', url: '/api/documents/5' }), res);

    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });

  it('returns 404 when the document does not exist', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'DELETE', url: '/api/documents/99' }), res);

    expect(res.statusCode).toBe(404);
  });

  it('does not allow GET on a single document', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', url: '/api/documents/5' }), res);

    expect(res.statusCode).toBe(405);
    expect(softDelete).not.toHaveBeenCalled();
  });
});
