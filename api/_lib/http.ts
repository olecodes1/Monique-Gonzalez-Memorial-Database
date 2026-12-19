import type { VercelRequest, VercelResponse } from '@vercel/node';

export class HttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function json(res: VercelResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function ok(res: VercelResponse, data: unknown, status = 200): void {
  json(res, status, { data });
}

export function fail(res: VercelResponse, status: number, error: string, code?: string): void {
  json(res, status, code ? { error, code } : { error });
}

export function requireMethod(req: VercelRequest, res: VercelResponse, methods: string[]): boolean {
  const m = (req.method || 'GET').toUpperCase();
  if (!methods.includes(m)) {
    res.setHeader('Allow', methods.join(', '));
    fail(res, 405, 'Method not allowed.');
    return false;
  }
  return true;
}

export function readBody<T = Record<string, unknown>>(req: VercelRequest): T {
  let body: unknown = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      throw new HttpError(400, 'Invalid request body.');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {} as T;
  }
  return body as T;
}

/** Reject state-changing requests whose Origin does not match this host or APP_URL. */
export function checkOrigin(req: VercelRequest): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  const origin = req.headers.origin;
  if (!origin) return true; // same-origin fetch without Origin or server-to-server tools
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  try {
    const originHost = new URL(origin).host;
    if (origin === process.env.APP_URL) return true;
    if (host && originHost === host) return true;
  } catch {
    return false;
  }
  return false;
}

export function getIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  const ip = raw ? raw.split(',')[0].trim() : (req.socket?.remoteAddress || '0.0.0.0');
  return ip.slice(0, 45);
}

type Handler = (req: VercelRequest, res: VercelResponse) => Promise<void> | void;

/** Wrap a handler with error handling and origin checks. */
export function api(handler: Handler) {
  return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
    try {
      if (!checkOrigin(req)) {
        fail(res, 403, 'Origin not allowed.');
        return;
      }
      await handler(req, res);
    } catch (err) {
      if (err instanceof HttpError) {
        fail(res, err.status, err.message, err.code);
        return;
      }
      console.error('[MG] Unhandled API error:', err);
      fail(res, 500, 'An unexpected error occurred. Please try again later.');
    }
  };
}

export function toInt(value: unknown, fallback: number, min = 1, max = 1000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function pagination(total: number, page: number, perPage: number) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    total,
    page: safePage,
    per_page: perPage,
    total_pages: totalPages,
    has_prev: safePage > 1,
    has_next: safePage < totalPages,
  };
}

export function parsePage(value: unknown, perPage: number, total: number) {
  const page = toInt(value, 1, 1, 1_000_000);
  const meta = pagination(total, page, perPage);
  return { meta, offset: (meta.page - 1) * perPage };
}
