// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import documentsHandler from '../../api/documents';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
import { mockReq, mockRes } from '../helpers/http';

vi.mock('../../api/_lib/db.js', () => ({
  dbConfigured: () => true,
  execute: vi.fn().mockResolvedValue({ insertId: 1 }),
  query: vi.fn().mockResolvedValue([]),
  queryOne: vi.fn(),
}));
vi.mock('../../api/_lib/audit.js', () => ({ audit: vi.fn() }));
vi.mock('../../api/_lib/softDelete.js', () => ({ softDelete: vi.fn(), restoreDeleted: vi.fn() }));
vi.mock('../../api/_lib/auth.js', () => ({
  requireAuth: vi.fn(),
  normalizeHash: (h: string) => h,
}));

const confAdmin: SessionUser = {
  user_id: 2,
  username: 'conf',
  role: 'conference_admin',
  full_name: 'Conference Admin',
  email: null,
  conference_id: 7,
  must_change_password: false,
};
const superadmin: SessionUser = { ...confAdmin, user_id: 1, username: 'superadmin', role: 'superadmin', conference_id: null };
const viewer: SessionUser = { ...confAdmin, user_id: 3, username: 'viewer', role: 'viewer', conference_id: null };

beforeEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/documents', () => {
  it('lists documents for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(query).mockResolvedValue([{ document_id: 1, title: 'Programme' }] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET' }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { documents: unknown[] } };
    expect(apiBody.data && apiBody.data.documents).toHaveLength(1);
  });

  it('scopes conference_admin to their conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', query: { member_id: '4' } }), res);

    expect(res.statusCode).toBe(200);
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('m.conference_id = ?');
  });
});

describe('POST /api/documents', () => {
  it('blocks viewers', async () => {
    vi.mocked(requireAuth).mockResolvedValue(viewer);
    const res = mockRes();
    await documentsHandler(
      mockReq({
        method: 'POST',
        body: { member_id: 5, title: 'Programme', document_type: 'funeral_programme', file_path: 'https://example.com/file.pdf' },
      }),
      res,
    );
    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('creates a document for conference_admin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 5, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 12 } as never);

    const res = mockRes();
    await documentsHandler(
      mockReq({
        method: 'POST',
        body: { member_id: 5, title: 'Programme', document_type: 'funeral_programme', file_path: 'https://example.com/file.pdf', file_size_bytes: 100 },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { document_id: number } };
    expect(apiBody.data).toMatchObject({ document_id: 12 });
    expect(audit).toHaveBeenCalledWith('ADD_DOCUMENT', expect.anything(), confAdmin, { member_id: 5, type: 'funeral_programme' });
  });
});

describe('DELETE /api/documents/:id', () => {
  it('blocks conference_admin from another conference', async () => {
    vi.mocked(requireAuth).mockResolvedValue(confAdmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ document_id: 1, member_id: 5, file_path: 'https://example.com/file.pdf', conference_id: 2 } as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'DELETE', query: { id: '1' } }), res);
    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });

  it('soft-deletes a document for superadmin', async () => {
    vi.mocked(requireAuth).mockResolvedValue(superadmin);
    vi.mocked(queryOne).mockResolvedValueOnce({ document_id: 1, member_id: 5, file_path: 'https://example.com/file.pdf', conference_id: null } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'DELETE', query: { id: '1' } }), res);
    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_documents', 1, 'https://example.com/file.pdf', 1);
    expect(audit).toHaveBeenCalledWith('DELETE_DOCUMENT', expect.anything(), superadmin, { document_id: 1 });
  });
});
