// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import documentsHandler from '../../api/documents';
import documentHandler from '../../api/documents';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db';
import { softDelete } from '../../api/_lib/softDelete';
import { mockReq, mockRes } from '../helpers/http";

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

function documentsBase(): SessionUser {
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

function documentsSuperadmin(): SessionUser {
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

function documentsViewer(): SessionUser {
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

describe('GET /api/documents', () => {
  it('lists documents for conference_admin correctly', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 2 } as never);
    vi.mocked(query).mockResolvedValue([{ document_id: 1, title: 'Tribute Document' }] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { documents: unknown[] } };
    expect(apiBody.data?.documents).toHaveLength(1);

    // Verify documents are filtered by conference_id when set
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('d.conference_id = ?');
    expect(String(sql)).toContain('7');
  });

  it('lists documents for superadmin without conference filter', async () => {
    const auth = vi.fn().mockResolvedValue(documentsSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ document_id: 2, title: 'Global Document' }] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { documents: unknown[] } };
    expect(apiBody.data?.documents).toHaveLength(1);

    // Verify no conference filter is applied for superadmin
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).not.toContain('d.conference_id = ?');
  });

  it('returns empty list when no documents exist', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await documentsHandler(mockReq({ method: 'GET', query: { page: '1' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { documents: unknown[] } };
    expect(apiBody.data?.documents).toHaveLength(0);
  });
});

describe('POST /api/documents', () => {
  it("creates a document for conference_admin when title is provided", async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(execute).mockResolvedValue({ insertId: 5 } as never);

    const res = mockRes();
    await documentsHandler(
      mockReq({
        method: 'POST',
        body: {
          title: 'Eulogy Transcript',
          document_type: 'tribute',
          file_path: '/documents/eulogy.pdf',
          file_size_bytes: 1024,
          member_id: 3,
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { document_id: number } };
    expect(apiBody.data).toMatchObject({ document_id: 5 });
    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[1]).toBe(7); // conference_id
    expect(audit).toHaveBeenCalledWith('ADD_DOCUMENT', expect.anything(), documentsBase(), { member_id: 3, document_type: 'tribute' });
  });

  it('returns 400 when title is missing', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await documentsHandler(
      mockReq({
        method: 'POST',
        body: {
          document_type: 'tribute',
          file_path: '/documents/eulogy.pdf',
          file_size_bytes: 1024,
          member_id: 3,
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });

  it('blocks viewers from creating documents', async () => {
    const auth = vi.fn().mockResolvedValue(documentsViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await documentsHandler(
      mockReq({
        method: 'POST',
        body: {
          title: 'Eulogy Transcript',
          document_type: 'tribute',
          file_path: '/documents/eulogy.pdf',
          file_size_bytes: 1024,
          member_id: 3,
        },
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('GET /api/documents/:id', () => {
  it('returns document by id', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({
      document_id: 5,
      title: 'Eulogy Transcript',
      document_type: 'tribute',
      file_path: '/documents/eulogy.pdf',
    } as never);

    const res = mockRes();
    await documentHandler(mockReq({ method: 'GET', query: { id: '5' } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { document: unknown } };
    expect(apiBody.data?.document).toEqual({
      document_id: 5,
      title: 'Eulogy Transcript',
      document_type: 'tribute',
      file_path: '/documents/eulogy.pdf',
    });
  });

  it('returns 404 when document not found', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await documentHandler(mockReq({ method: 'GET', query: { id: '99' } }), res);

    expect(res.statusCode).toBe(404);
  });
});

describe('PATCH /api/documents/:id', () => {
  it('updates document title for conference_admin', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ document_id: 5, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ affectedRows: 1 } as never);

    const res = mockRes();
    await documentHandler(
      mockReq({
        method: 'PATCH',
        query: { id: '5' },
        body: { title: 'Updated Eulogy Transcript' },
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { document: unknown } };
    expect(apiBody.data?.document?.title).toBe('Updated Eulogy Transcript');
    expect(vi.mocked(execute).mock.calls[0][1]).toContain('Updated Eulogy Transcript');
    expect(audit).toHaveBeenCalledWith('UPDATE_DOCUMENT', expect.anything(), documentsBase(), { document_id: 5, title: 'Updated Eulogy Transcript' });
  });

  it('blocks update when document belongs to another conference', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ document_id: 5, conference_id: 9 } as never);

    const res = mockRes();
    await documentHandler(
      mockReq({
        method: 'PATCH',
        query: { id: '5' },
        body: { title: 'Updated Title" },
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/documents/:id', () => {
  it('removes document for conference_admin', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ document_id: 5, file_path: '/documents/eulogy.pdf', conference_id: 7 } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await documentHandler(mockReq({ method: 'DELETE', query: { id: '5' } }), res);

    expect(res.statusCode).toBe(200);
    expect(softDelete).toHaveBeenCalledWith('mg_documents', 5, '/documents/eulogy.pdf', 5);
    expect(audit).toHaveBeenCalledWith('DELETE_DOCUMENT', expect.anything(), documentsBase(), { document_id: 5 });
  });

  it('blocks removal when document belongs to another conference', async () => {
    const auth = vi.fn().mockResolvedValue(documentsBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ document_id: 5, conference_id: 9 } as never);

    const res = mockRes();
    await documentHandler(mockReq({ method: 'DELETE', query: { id: '5' } }), res);

    expect(res.statusCode).toBe(403);
    expect(softDelete).not.toHaveBeenCalled();
  });
});

describe('GET /api/documents/:id/download', () => {
  it('returns download ok for superadmin when the document exists', async () => {
    const auth = vi.fn().mockResolvedValue(documentsSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ document_id: 5, file_path: '/documents/eulogy.pdf' } as never);

    const req = mockReq({ method: 'GET', query: { id: '5', action: 'download' } });
    const res = mockRes();
    await documentHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(vi.mocked(queryOne).mock.calls[0][0]).toContain('mg_documents');
  });

  it('returns 404 for the download action when the document does not exist', async () => {
    const auth = vi.fn().mockResolvedValue(documentsSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue(null as never);

    const req = mockReq({ method: 'GET', query: { id: '99', action: 'download" } });
    const res = mockRes();
    await documentHandler(req, res);

    expect(res.statusCode).toBe(404);
  });
});
