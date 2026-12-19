import { describe, expect, it } from 'vitest';
import { isUploadKind, safeFilename, UPLOAD_GROUPS } from '../../api/_lib/storage';

describe('storage helpers', () => {
  it('generates a safe timestamped filename with a random suffix', () => {
    const name = safeFilename('My Photo (1).JPG');
    expect(name).toMatch(/^\d{14}_My_Photo__1__[0-9a-f]{8}\.jpg$/);
  });

  it('blocks double extensions with executable parts', () => {
    expect(() => safeFilename('shell.php.jpg')).toThrow('Invalid filename.');
    expect(safeFilename('normal.jpeg')).toMatch(/\.jpeg$/);
  });

  it('recognises upload kinds and their limits', () => {
    expect(isUploadKind('profile')).toBe(true);
    expect(isUploadKind('media')).toBe(true);
    expect(isUploadKind('documents')).toBe(true);
    expect(isUploadKind('other')).toBe(false);
    expect(UPLOAD_GROUPS.profile.maxBytes).toBe(5 * 1024 * 1024);
    expect(UPLOAD_GROUPS.media.maxBytes).toBe(100 * 1024 * 1024);
    expect(UPLOAD_GROUPS.documents.mime).toEqual(['application/pdf']);
  });
});
