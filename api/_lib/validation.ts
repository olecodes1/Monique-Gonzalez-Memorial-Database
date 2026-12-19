import { HttpError } from './http.js';

/** Trim, strip HTML tags and truncate — mirrors mg_clean_string(). */
export function cleanString(value: unknown, max = 255): string {
  if (value === null || value === undefined) return '';
  const s = String(value).replace(/<[^>]*>/g, '').trim();
  return Array.from(s).slice(0, max).join('');
}

/** Return an integer or null — mirrors mg_clean_int(). */
export function cleanInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
      return parseInt(value, 10);
    }
    return null;
  }
  return n;
}

/** Return a valid YYYY-MM-DD date string or null — mirrors mg_clean_date(). */
export function cleanDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return s;
}

export function cleanEmail(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

export function enumOrNull<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value);
  return (allowed as readonly string[]).includes(s) ? (s as T) : null;
}

export function isHttpsUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Parse a positive integer route/query id, or throw 400. */
export function positiveId(value: unknown): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Invalid request.');
  return n;
}

/** Throws 400 when any validation error is present. */
export function assertValid(errors: string[]): void {
  if (errors.length > 0) {
    throw new HttpError(400, errors[0]);
  }
}
