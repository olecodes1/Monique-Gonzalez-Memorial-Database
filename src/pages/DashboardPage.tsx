import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import StatCard from '../components/StatCard';
import { ServiceBadge } from '../components/StatusBadge';
import { Loading } from '../components/Loading';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate } from '../lib/format';
import type { DashboardData } from '../lib/types';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardData>('/dashboard'),
  });

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h2 className="mg-page-title mb-1">
            <i className="fa-solid fa-gauge-high me-2" />
            Dashboard
          </h2>
          <p className="text-muted small mb-0">Welcome back, {user?.full_name || user?.username}</p>
        </div>
        {user && user.role !== 'viewer' && (
          <Link to="/members/new" className="btn btn-mg-primary btn-sm">
            <i className="fa-solid fa-plus me-1" />
            Add Member
          </Link>
        )}
      </div>

      {isLoading && <Loading />}
      {error && <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not load dashboard.'}</div>}

      {data && (
        <>
          <div className="row g-4 mb-4">
            <div className="col-sm-6 col-xl-3">
              <StatCard icon="fa-users" tone="primary" number={data.stats.totalMembers} label="Total Members" />
            </div>
            <div className="col-sm-6 col-xl-3">
              <StatCard icon="fa-cross" tone="gold" number={data.stats.totalDeceased} label="Deceased Members" />
            </div>
            <div className="col-sm-6 col-xl-3">
              <StatCard icon="fa-clock" tone="warning" number={data.stats.pendingApproval} label="Pending Approval" />
            </div>
            <div className="col-sm-6 col-xl-3">
              <StatCard icon="fa-heart" tone="info" number={data.stats.pendingTributes} label="Tributes Awaiting Review" />
            </div>
          </div>

          <div className="card mg-card">
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">
                <i className="fa-solid fa-cross me-2 text-gold" />
                Recent Deceased Members
              </h5>
              <Link to="/deceased" className="btn btn-sm btn-outline-secondary">
                View All
              </Link>
            </div>
            <div className="card-body p-0">
              {data.recentDeceased.length > 0 ? (
                <div className="table-responsive">
                  <table className="table table-hover mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>Name</th>
                        <th>Conference</th>
                        <th>Date of Passing</th>
                        <th>Service Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentDeceased.map((r) => (
                        <tr key={r.member_id}>
                          <td className="fw-semibold">
                            {r.name} {r.surname_name}
                          </td>
                          <td>{r.conference_name || '—'}</td>
                          <td>{formatDate(r.date_of_passing)}</td>
                          <td>
                            <ServiceBadge status={r.included_in_service} />
                          </td>
                          <td>
                            <Link to={`/members/${r.member_id}`} className="btn btn-sm btn-outline-primary">
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 text-center text-muted">
                  <i className="fa-solid fa-inbox fa-2x mb-2 d-block" />
                  No deceased members recorded yet.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
