import { formatNumber } from '../lib/format';

interface StatCardProps {
  icon: string;
  tone: 'primary' | 'gold' | 'warning' | 'info';
  number: number;
  label: string;
}

export default function StatCard({ icon, tone, number, label }: StatCardProps) {
  return (
    <div className="card mg-stat-card h-100">
      <div className="card-body d-flex align-items-center gap-3">
        <div className={`mg-stat-icon bg-${tone}-soft`}>
          <i className={`fa-solid ${icon}`} />
        </div>
        <div>
          <div className="mg-stat-number">{formatNumber(number)}</div>
          <div className="mg-stat-label">{label}</div>
        </div>
      </div>
    </div>
  );
}
