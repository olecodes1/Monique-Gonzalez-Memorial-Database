import { describe, expect, it } from 'vitest';
import {
  componentLabel,
  formatDate,
  initials,
  memberStatusBadge,
  roleLabel,
  serviceBadge,
  truncate,
  docTypeLabel,
} from '../../src/lib/format';

describe('format helpers', () => {
  it('formats dates without timezone shifts', () => {
    expect(formatDate('2026-12-19')).toBe('19 Dec 2026');
    expect(formatDate('2026-12-19 08:05:00', true)).toBe('19 Dec 2026 08:05');
    expect(formatDate(null)).toBe('—');
  });

  it('builds initials from first and last name', () => {
    expect(initials('monique', 'Gonzalez')).toBe('MG');
    expect(initials('', '')).toBe('');
  });

  it('maps statuses to bootstrap badges', () => {
    expect(memberStatusBadge('Active')).toBe('bg-success');
    expect(memberStatusBadge('Deceased')).toBe('bg-dark');
    expect(serviceBadge('Yes')).toBe('bg-success');
    expect(serviceBadge('No')).toBe('bg-danger');
    expect(serviceBadge(null)).toBe('bg-warning text-dark');
  });

  it('maps labels and truncates text', () => {
    expect(componentLabel('YA')).toBe('Young Adults');
    expect(componentLabel(null)).toBe('—');
    expect(roleLabel('conference_admin')).toBe('Conference admin');
    expect(docTypeLabel('funeral_programme')).toBe('funeral programme');
    expect(truncate('abcdef', 3)).toBe('abc…');
    expect(truncate('abc', 3)).toBe('abc');
  });
});
