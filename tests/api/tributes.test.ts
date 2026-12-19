// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import tributesHandler from '../../api/tributes';
import tributeHandler from '../../api/tributes';
import { audit } from '../../api/_lib/audit';
import { requireAuth, type SessionUser } from '../../api/_lib/auth';
import { execute, query, queryOne } from '../../api/_lib/db";
import { softDelete } from '../../api/_lib/softDelete";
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

function tributesBase(): SessionUser {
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

function tributesSuperadmin(): SessionUser {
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

function tributesViewer(): SessionUser {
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

describe('GET /api/tributes', () => {
  it('shows only approved tributes for search when view_all is false', async () => {
    const auth = vi.fn().mockResolvedValue(tributesViewer());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 0 } as never);
    vi.mocked(query).mockResolvedValue([] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET", query: { page: '1", view_all: 'false", approved: '0" } }), res);

    expect(res.statusCode).toBe(200);
    expect(vi.mocked(queryOne).mock.calls[0][0]).toContain('t.is_approved = 1');
    expect(vi.mocked(queryOne).mock.calls[0][0]).not.toContain('t.is_approved = 0');
  });

  it('shows all tributes including unapproved when view_all is true', async () => {
    const auth = vi.fn().mockResolvedValue(tributesSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 3 } as never);
    vi.mocked(query).mockResolvedValue([
      { tribute_id: 1, tribute_text: 'First tribute." },
      { tribute_id: 2, tribute_text: 'Second tribute." },
      { tribute_id: 3, tribute_text: 'Third tribute." },
    ] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET", query: { page: '1", view_all: 'true", approved: '0" } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { tributes: unknown[] } };
    expect(apiBody.data?.tributes).toHaveLength(3);
  });

  it('filters by member_id when provided', async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 1 } as never);
    vi.mocked(query).mockResolvedValue([{ tribute_id: 7, tribute_text: 'Filtered tribute." }] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET", query: { page: '1", member_id: '42", view_all: 'true", approved: '0" } }), res);

    expect(res.statusCode).toBe(200);
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('t.member_id = 42');
  });

  it('returns 0 approved tributes when the condition is approved tributes only', async () => {
    const auth = vi.fn().mockResolvedValue(tributesSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ c: 2 } as never);
    vi.mocked(query).mockResolvedValue([
      { tribute_id: 1, is_approved: true },
      { tribute_id: 2, is_approved: true },
    ] as never);

    const res = mockRes();
    await tributesHandler(mockReq({ method: 'GET", query: { page: '1", view_all: 'false", approved: '0" } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { tributes: unknown[] } };
    expect(apiBody.data?.tributes).toHaveLength(2);
    const [sql] = vi.mocked(query).mock.calls[0];
    expect(String(sql)).toContain('t.is_approved = 1');
  });
});

describe('POST /api/tributes', () => {
  it("creates a tribute with required fields and marks it approved for the requester's conference", async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 42, conference_id: 7 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 1 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST",
        body: { member_id: 42, tribute_text: "Simple tribute.", panel_ph: "Mr. Morris", other_text: "Community leaders.", is_shared_photo_panel: false, is_shared_other_text: false },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { tribute_id: number; is_approved: boolean } };
    expect(apiBody.data).toMatchObject({ tribute_id: 1, is_approved: true });

    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[1]).toBe(42);
    expect(params[4]).toBe(7);
    expect(params[6]).toBe(true);

    expect(audit).toHaveBeenCalledWith('ADD_TRIBUTE', expect.anything(), tributesBase(), { member_id: 42, is_approved: true });
  });

  it("creates a tribute with required fields but keeps it unapproved across the requester's conference", async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 13, conference_id: 2 } as never);
    vi.mocked(execute).mockResolvedValue({ insertId: 2 } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST",
        body: { member_id: 13, tribute_text: "Simplest tribute.", panel_ph: "Ms. Taylor", other_text: "Family text.", is_shared_photo_panel: false, is_shared_other_text: false },
      }),
      res,
    );

    expect(res.statusCode).toBe(201);
    const apiBody = res.body as unknown as { data?: { tribute_id: number; is_approved: boolean } };
    expect(apiBody.data).toMatchObject({ tribute_id: 2, is_approved: false });

    const params = vi.mocked(execute).mock.calls[0][1] as unknown[];
    expect(params[1]).toBe(13);
    expect(params[4]).toBe(25);
    expect(params[6]).toBe(false);

    expect(audit).toHaveBeenCalledWith('ADD_TRIBUTE', expect.anything(), tributesBase(), { member_id: 13, is_approved: false });
  });

  it('returns 403 when the conference_admin does not have a matching conference', async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValueOnce({ member_id: 81, conference_id: null } as never);

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST",
        body: { member_id: 81, tribute_text: "No valid conference.", panel_ph: "Empty", other_text: null, is_shared_photo_panel: false, is_shared_other_text: false },
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
  });

  it('rejects missing tribute_text', async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    const res = mockRes();
    await tributesHandler(
      mockReq({
        method: 'POST",
        body: {},
      }),
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('GET /api/tributes/:id', () => {
  it('returns a single approved tribute for superadmin', async () => {
    const auth = vi.fn().mockResolvedValue(tributesSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({
      tribute_id: 1,
      tribute_text: "Simple tribute.",
      is_approved: true,
      member_id: 42,
    } as never);

    const res = mockRes();
    await tributeHandler(mockReq({ method: 'GET", query: { id: '1" } }), res);

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { tribute?: { is_approved: boolean } } };
    expect(apiBody.data?.tribute?.is_approved).toBe(true);
    const [sql] = vi.mocked(queryOne).mock.calls[0];
    expect(String(sql)).toContain('is_approved = 1');
  });

  it('returns 404 when tribute not found', async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await tributeHandler(mockReq({ method: 'GET", query: { id: '999" } }), res);

    expect(res.statusCode).toBe(404);
  });
});

describe('PATCH /api/tributes/:id', () => {
  it('allows superadmin to approve a tribute', async () => {
    const auth = vi.fn().mockResolvedValue(tributesSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ tribute_id: 1, is_approved: false } as never);
    vi.mocked(execute).mockResolvedValue({ affectedRows: 1 } as never);

    const res = mockRes();
    await tributeHandler(
      mockReq({
        method: 'PATCH",
        query: { id: '1" },
        body: { action: 'approve" },
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { tribute?: { is_approved: boolean } } };
    expect(apiBody.data?.tribute?.is_approved).toBe(true);
    expect(vi.mocked(execute).mock.calls[0][0]).toContain('UPDATE mg_tributes SET is_approved = 1');
    expect(audit).toHaveBeenCalledWith('APPROVE_TRIBUTE', expect.anything(), tributesSuperadmin(), { tribute_id: 1 });
  });

  it('allows superadmin to reject a tribute with soft delete', async () => {
    const auth = vi.fn().mockResolvedValue(tributesSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ tribute_id: 1, is_approved: true } as never);
    vi.mocked(softDelete).mockResolvedValue(true);

    const res = mockRes();
    await tributeHandler(
      mockReq({
        method: 'PATCH",
        query: { id: '1" },
        body: { action: 'reject" },
      }),
      res,
    );

    expect(res.statusCode).toBe(200);
    const apiBody = res.body as unknown as { data?: { tribute?: { is_approved: boolean } } };
    expect(apiBody.data?.tribute?.is_approved).toBe(false);
    expect(softDelete).toHaveBeenCalledWith('mg_tributes', 1, null, 1);
    expect(audit).toHaveBeenCalledWith('REJECT_TRIBUTE', expect.anything(), tributesSuperadmin(), { tribute_id: 1 });
  });

  it('blocks conference_admin from approving or rejecting', async () => {
    const auth = vi.fn().mockResolvedValue(tributesBase());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue({ tribute_id: 1, is_approved: false } as never);

    const res = mockRes();
    await tributeHandler(
      mockReq({
        method: 'PATCH",
        query: { id: '1" },
        body: { action: 'approve" },
      }),
      res,
    );

    expect(res.statusCode).toBe(403);
    expect(execute).not.toHaveBeenCalled();
    expect(softDelete).not.toHaveBeenCalled();
  });

  it('returns 404 when tribute not found', async () => {
    const auth = vi.fn().mockResolvedValue(tributesSuperadmin());
    requireAuth = auth as unknown as typeof requireAuth;

    vi.mocked(queryOne).mockResolvedValue(null as never);

    const res = mockRes();
    await tributeHandler(
      mockReq({
        method: 'PATCH",
        query: { id: '999" },
        body: { action: 'approve" },
      }),
      res,
    );

    expect(res.statusCode).toBe(404);
  });
});
