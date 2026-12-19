import { afterEach, describe, expect, it } from 'vitest';
import { checkOrigin, parsePage, toInt } from '../../api/_lib/http';
import { mockReq } from '../helpers/http';

describe('http helpers', () => {
  const originalAppUrl = process.env.APP_URL;

  afterEach(() => {
    if (originalAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = originalAppUrl;
  });

  it('toInt clamps and falls back', () => {
    expect(toInt('5', 1, 1, 100)).toBe(5);
    expect(toInt('0', 3, 2, 100)).toBe(2);
    expect(toInt('999', 1, 1, 100)).toBe(100);
    expect(toInt('abc', 4, 1, 100)).toBe(4);
  });

  it('parsePage returns clamped meta and offset', () => {
    const { meta, offset } = parsePage('3', 25, 30);
    expect(meta).toMatchObject({ total: 30, page: 2, per_page: 25, total_pages: 2 });
    expect(meta.has_prev).toBe(true);
    expect(meta.has_next).toBe(false);
    expect(offset).toBe(25);
  });

  it('checkOrigin allows GET and same-host requests', () => {
    delete process.env.APP_URL;
    expect(checkOrigin(mockReq({ method: 'POST', headers: { origin: 'https://evil.example', host: 'app.test' } }))).toBe(false);
    expect(checkOrigin(mockReq({ method: 'POST', headers: { origin: 'https://app.test', host: 'app.test' } }))).toBe(true);
    expect(checkOrigin(mockReq({ method: 'GET', headers: { origin: 'https://evil.example', host: 'app.test' } }))).toBe(true);
  });

  it('checkOrigin accepts APP_URL', () => {
    process.env.APP_URL = 'https://mg.example.org';
    const req = mockReq({ method: 'PATCH', headers: { origin: 'https://mg.example.org', host: 'internal' } });
    expect(checkOrigin(req)).toBe(true);
  });
});
