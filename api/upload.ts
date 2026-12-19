import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { requireAuth } from './_lib/auth.js';
import { api, HttpError, json } from './_lib/http.js';
import { isUploadKind, UPLOAD_GROUPS } from './_lib/storage.js';

/**
 * POST /api/upload — Vercel Blob client-upload token + completion callback.
 * The client sends `kind` in clientPayload: 'profile' | 'media' | 'documents'.
 */
export default api(async (req, res) => {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const body = req.body as HandleUploadBody;
  const result = await handleUpload({
    body,
    request: req as unknown as Request,
    token: process.env.BLOB_READ_WRITE_TOKEN,
    onBeforeGenerateToken: async (_pathname, clientPayload) => {
      let kind = 'media';
      try {
        const parsed = JSON.parse(clientPayload || '{}') as { kind?: unknown };
        if (isUploadKind(parsed.kind)) kind = parsed.kind;
      } catch {
        throw new HttpError(400, 'Invalid upload request.');
      }

      // Only staff (superadmin / conference_admin) may upload files.
      const user = await requireAuth(req, { roles: ['superadmin', 'conference_admin'] });
      const group = UPLOAD_GROUPS[kind as keyof typeof UPLOAD_GROUPS];

      return {
        allowedContentTypes: [...group.mime],
        maximumSizeInBytes: group.maxBytes,
        addRandomSuffix: true,
        allowOverwrite: false,
        tokenPayload: JSON.stringify({ userId: user.user_id, kind }),
      };
    },
    onUploadCompleted: async () => {
      // Metadata is saved by the follow-up API call (members/media/documents).
    },
  });

  json(res, 200, result);
});

export const config = {
  runtime: 'experimental-edge',
} as const;
