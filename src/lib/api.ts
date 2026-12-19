import { upload } from '@vercel/blob/client';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface FetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/** Fetch wrapper for /api. Returns the unwrapped `data` field. */
export async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    signal,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let payload: Record<string, unknown> | null = null;
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      (payload?.error as string) || 'Request failed. Please try again.',
      payload?.code as string | undefined,
    );
  }
  return (payload && 'data' in payload ? payload.data : payload) as T;
}

/** Build a query string omitting empty values. */
export function qs(params: Record<string, string | number | null | undefined>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== null && v !== undefined && v !== '') usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

// ---------------------------------------------------------------------------
// Uploads (direct to Vercel Blob, bypasses the 4.5 MB function body limit)
// ---------------------------------------------------------------------------

export type UploadKind = 'profile' | 'media' | 'documents';

export interface UploadResult {
  url: string;
  size: number;
}

const ALLOWED_MIME: Record<UploadKind, string[]> = {
  profile: ['image/jpeg', 'image/png', 'image/webp'],
  media: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
  ],
  documents: ['application/pdf'],
};

const MAX_BYTES: Record<UploadKind, number> = {
  profile: 5 * 1024 * 1024,
  media: 100 * 1024 * 1024,
  documents: 25 * 1024 * 1024,
};

const IMAGE_MAX_BYTES = 15 * 1024 * 1024;

/** Client-side file checks matching the PHP limits before uploading. */
export function validateFile(file: File, kind: UploadKind): string | null {
  if (!ALLOWED_MIME[kind].includes(file.type)) {
    const label =
      kind === 'documents'
        ? 'PDF'
        : kind === 'profile'
          ? 'JPG, PNG or WEBP'
          : 'JPG, PNG, WEBP, GIF, MP4, WEBM or MOV';
    return `File type not allowed. Accepted: ${label}`;
  }
  const isMediaImage = kind === 'media' && file.type.startsWith('image/');
  const limit = isMediaImage ? IMAGE_MAX_BYTES : MAX_BYTES[kind];
  if (file.size > limit) {
    const mb = Math.round((limit / (1024 * 1024)) * 10) / 10;
    return `File exceeds maximum allowed size of ${mb} MB.`;
  }
  if (/\.(php|phtml|phar|cgi|pl|py|sh|exe)\b/i.test(file.name.split('.').slice(0, -1).join('.'))) {
    return 'Invalid filename.';
  }
  return null;
}

function safeName(name: string): string {
  const parts = name.split('.');
  const ext = (parts.length > 1 ? parts.pop()! : 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = (parts.join('.') || 'file').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'file';
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const hex = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
  return `${stamp}_${base}_${hex}.${ext}`;
}

export async function uploadToBlob(file: File, kind: UploadKind, folder: string): Promise<UploadResult> {
  const pathname = `${folder}/${safeName(file.name)}`;
  let lastError: unknown = null;
  // Retry once to cover the blob callback race on local dev.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const blob = await upload(pathname, file, {
        access: 'public',
        handleUploadUrl: '/api/upload',
        clientPayload: JSON.stringify({ kind }),
      });
      return { url: blob.url, size: file.size };
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    lastError instanceof Error ? lastError.message : 'File upload failed. Please try again.',
  );
}
