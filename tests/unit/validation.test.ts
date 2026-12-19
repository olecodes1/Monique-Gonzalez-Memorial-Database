import { describe, expect, it } from 'vitest';
import { assertValid, cleanDate, cleanEmail, cleanInt, cleanString, enumOrNull, isHttpsUrl, positiveId } from '../../api/_lib/validation';
import { HttpError } from '../../api/_lib/http';
describe('validation helpers', () => {
  it('cleanString trims, strips tags and truncates', () => { expect(cleanString('  <b>Grace</b>  ')).toBe('Grace'); expect(cleanString('abcdef', 3)).toBe('abc'); expect(cleanString(null)).toBe(''); });
  it('cleanInt accepts integers and rejects junk', () => { expect(cleanInt('42')).toBe(42); expect(cleanInt(7)).toBe(7); expect(cleanInt('')).toBe(null); expect(cleanInt('abc')).toBe(null); expect(cleanInt('3.5')).toBe(null); });
  it('cleanDate only accepts real YYYY-MM-DD dates', () => { expect(cleanDate('2026-12-19')).toBe('2026-12-19'); expect(cleanDate('2026-02-30')).toBe(null); expect(cleanDate('19/12/2026')).toBe(null); expect(cleanDate('')).toBe(null); });
  it('cleanEmail returns null for invalid values', () => { expect(cleanEmail('a@b.org')).toBe('a@b.org'); expect(cleanEmail('not-an-email')).toBe(null); });
  it('enumOrNull enforces allowed values', () => { expect(enumOrNull('Deceased', ['Active','Deceased'])).toBe('Deceased'); expect(enumOrNull('Nope', ['Active','Deceased'])).toBe(null); expect(enumOrNull('', ['Active'])).toBe(null); });
  it('isHttpsUrl requires https', () => { expect(isHttpsUrl('https://x.public.blob.vercel-storage.com/a.jpg')).toBe(true); expect(isHttpsUrl('http://example.com/a.jpg')).toBe(false); expect(isHttpsUrl('javascript:alert(1)')).toBe(false); });
  it('positiveId parses ids and throws 400 on bad input', () => { expect(positiveId('12')).toBe(12); expect(() => positiveId('0')).toThrow(HttpError); expect(() => positiveId('abc')).toThrow('Invalid request.'); });
  it('assertValid throws the first error', () => { expect(() => assertValid([])).not.toThrow(); expect(() => assertValid(['Name is required.','Other'])).toThrow('Name is required.'); });
});