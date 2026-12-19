import { memberStatusBadge, serviceBadge } from '../lib/format';

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${memberStatusBadge(status)}`}>{status}</span>;
}

export function ServiceBadge({ status, className = '' }: { status: string | null | undefined; className?: string }) {
  const value = status || 'Pending';
  return <span className={`badge ${serviceBadge(value)} ${className}`.trim()}>{value}</span>;
}

export default StatusBadge;
