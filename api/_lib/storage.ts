/** Upload limits and filename rules (mirrors config.php + validation.php). */
export const UPLOAD_GROUPS = {
  profile: {
    maxBytes: 5 * 1024 * 1024,
    ext: ['jpg', 'jpeg', 'png', 'webp'],
    mime: ['image/jpeg', 'image/png', 'image/webp'],
  },
  media: {
    maxBytes: 100 * 1024 * 1024,
    ext: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov'],
    mime: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'video/mp4',
      'video/webm',
      'video/quicktime',
    ],
  },
  documents: {
    maxBytes: 25 * 1024 * 1024,
    ext: ['pdf'],
    mime: ['application/pdf'],
  },
} as const;

export type UploadKind = keyof typeof UPLOAD_GROUPS;

export function isUploadKind(value: unknown): value is UploadKind {
  return value === 'profile' || value === 'media' || value === 'documents';
}

/** Generate a safe, unique filename. Format: YYYYMMDDHHiiss_<safe_base>_<8hex>.<ext> */
export function safeFilename(originalName: string): string {
  const clean = String(originalName || 'file');
  const parts = clean.split('.');
  const ext = parts.length > 1 ? parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : 'bin';
  const base = parts.join('.');
  if (/\.(php|phtml|phar|cgi|pl|py|sh|exe)\b/i.test(base)) {
    throw new Error('Invalid filename.');
  }
  const safeBase = base.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'file';
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  const hex = Array.from({ length: 4 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
  return `${stamp}_${safeBase}_${hex}.${ext}`;
}
