import { Link } from 'react-router-dom';
import { formatDate, truncate } from '../lib/format';
import { ServiceBadge } from './StatusBadge';

export interface DeceasedCardItem {
  member_id: number;
  name: string;
  surname_name: string;
  profile_photo_path: string | null;
  component: string | null;
  church_name: string | null;
  date_of_passing: string | null;
  memorial_year: number | null;
  included_in_service: string;
  tribute_summary: string | null;
  conference_name: string | null;
}

interface MemorialCardProps {
  item: DeceasedCardItem;
  to?: string;
  showService?: boolean;
}

export default function MemorialCard({ item, to, showService = true }: MemorialCardProps) {
  return (
    <div className="card mg-memorial-card h-100">
      <div className="mg-memorial-photo-wrap">
        {item.profile_photo_path ? (
          <img
            src={item.profile_photo_path}
            alt={`${item.name} ${item.surname_name}`}
            className="mg-memorial-photo"
          />
        ) : (
          <div className="mg-memorial-photo-placeholder">
            <i className="fa-solid fa-user fa-3x" />
          </div>
        )}
        {showService && <ServiceBadge status={item.included_in_service} className="mg-memorial-badge" />}
      </div>
      <div className="card-body">
        <h6 className="fw-bold mb-1">
          {item.surname_name}, {item.name}
        </h6>
        <p className="small text-muted mb-1">
          {item.conference_name || '—'}
          <br />
          {item.church_name || ''}
        </p>
        {item.date_of_passing && (
          <p className="small mb-1">
            <i className="fa-solid fa-calendar-xmark me-1 text-gold" />
            {formatDate(item.date_of_passing)}
          </p>
        )}
        {item.tribute_summary && (
          <p className="small text-muted fst-italic mt-2 mb-0" style={{ lineHeight: 1.4 }}>
            “{truncate(item.tribute_summary, 100)}”
          </p>
        )}
      </div>
      <div className="card-footer bg-transparent border-top-0 pt-0">
        <Link
          to={to ?? `/memorials/${item.member_id}`}
          className="btn btn-outline-primary btn-sm w-100"
        >
          <i className="fa-solid fa-eye me-1" />
          View Profile
        </Link>
      </div>
    </div>
  );
}
