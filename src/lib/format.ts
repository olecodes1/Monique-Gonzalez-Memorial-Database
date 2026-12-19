/** Parse a DB date or datetime string without timezone shifts. */
function parseDbDate(value: string): Date | null {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const d = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4] || 0),
    Number(m[5] || 0),
    Number(m[6] || 0),
  );
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return '—';
  const d = parseDbDate(value);
  if (!d) return value;
  const date = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  if (!withTime) return date;
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${date} ${time}`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-GB');
}

export function initials(name: string, surname: string): string {
  return `${(name || '').trim().charAt(0)}${(surname || '').trim().charAt(0)}`.toUpperCase();
}

export const COMPONENT_LABELS: Record<string, string> = {
  MB: 'Mite Box',
  AS: 'Amos Society',
  Y: 'Youth',
  YA: 'Young Adults',
};

export function componentLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return COMPONENT_LABELS[value] || value;
}

export function memberStatusBadge(status: string): string {
  switch (status) {
    case 'Active':
      return 'bg-success';
    case 'Inactive':
      return 'bg-secondary';
    case 'Deceased':
      return 'bg-dark';
    default:
      return 'bg-warning text-dark';
  }
}

export function serviceBadge(status: string | null | undefined): string {
  switch (status) {
    case 'Yes':
      return 'bg-success';
    case 'No':
      return 'bg-danger';
    default:
      return 'bg-warning text-dark';
  }
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'superadmin':
      return 'Superadmin';
    case 'conference_admin':
      return 'Conference admin';
    case 'viewer':
      return 'Viewer';
    default:
      return role;
  }
}

export function docTypeLabel(type: string): string {
  return (type || '').replace(/_/g, ' ');
}

export function truncate(text: string | null | undefined, max: number): string {
  if (!text) return '';
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : text;
}
