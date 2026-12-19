import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import { ServiceBadge } from '../components/StatusBadge';
import { Loading } from '../components/Loading';
import { apiFetch, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate } from '../lib/format';
import type { ReportData, ReportRecord } from '../lib/types';

export default function ReportsPage() {
  const { user } = useAuth();
  const isConfAdmin = user?.role === 'conference_admin';
  const currentYear = new Date().getFullYear();

  const [year, setYear] = useState(String(currentYear));
  const [conferenceId, setConferenceId] = useState('');
  const [component, setComponent] = useState('');
  const [status, setStatus] = useState('Yes');
  const [filters, setFilters] = useState({ year: String(currentYear), conference_id: '', component: '', status: 'Yes' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['report', filters],
    queryFn: () => apiFetch<ReportData>(`/reports/memorial${qs(filters)}`),
  });

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    setFilters({ year, conference_id: conferenceId, component, status });
  }

  const years = data?.years ?? [];
  const yearOptions = years.includes(Number(year)) ? years : [Number(year), ...years];
  const exportParams = qs({
    year: filters.year,
    conference_id: filters.conference_id,
    component: filters.component,
    status: filters.status,
  });

  const grouped = new Map<string, ReportRecord[]>();
  for (const r of data?.records ?? []) {
    const key = r.conference_name || 'Unknown';
    const list = grouped.get(key) ?? [];
    list.push(r);
    grouped.set(key, list);
  }

  const selectedConference = data?.conferences.find((c) => String(c.conference_id) === String(filters.conference_id));

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-file-lines me-2" />
          Memorial Reports
        </h2>
        {data && data.records.length > 0 && (
          <Link to={`/reports/export${exportParams}`} target="_blank" className="btn btn-sm btn-mg-primary">
            <i className="fa-solid fa-print me-1" />
            Generate Printable Booklet
          </Link>
        )}
      </div>

      <div className="card mg-card mb-4">
        <div className="card-body">
          <form className="row g-2 align-items-end" onSubmit={applyFilters}>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">
                Memorial Year <span className="text-danger">*</span>
              </label>
              <select className="form-select form-select-sm" value={year} onChange={(e) => setYear(e.target.value)}>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            {!isConfAdmin && (
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Conference</label>
                <select
                  className="form-select form-select-sm"
                  value={conferenceId}
                  onChange={(e) => setConferenceId(e.target.value)}
                >
                  <option value="">All Conferences</option>
                  {(data?.conferences ?? []).map((c) => (
                    <option key={c.conference_id} value={c.conference_id}>
                      {c.conference_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Component</label>
              <select className="form-select form-select-sm" value={component} onChange={(e) => setComponent(e.target.value)}>
                <option value="">All</option>
                <option value="MB">Mite Box</option>
                <option value="AS">Amos Society</option>
                <option value="Y">Youth</option>
                <option value="YA">Young Adults</option>
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Service Status</label>
              <select className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="Yes">Approved</option>
                <option value="Pending">Pending</option>
                <option value="">All</option>
              </select>
            </div>
            <div className="col-auto">
              <button type="submit" className="btn btn-mg-primary btn-sm">
                Generate
              </button>
            </div>
          </form>
        </div>
      </div>

      {isLoading && <Loading />}
      {error && <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not load report.'}</div>}

      {data && data.records.length > 0 ? (
        <>
          <div className="alert alert-info d-flex gap-3 align-items-center mb-4">
            <i className="fa-solid fa-dove fa-2x" />
            <div>
              <strong>Monique Gonzalez Memorial Service — {filters.year}</strong>
              <br />
              {data.records.length} member{data.records.length !== 1 ? 's' : ''} to be honoured
              {selectedConference ? ` from ${selectedConference.conference_name}` : ''}
            </div>
          </div>

          {Array.from(grouped.entries()).map(([confName, records]) => (
            <div key={confName} className="card mg-card mb-4">
              <div className="card-header">
                <h5 className="mb-0">
                  <i className="fa-solid fa-church me-2 text-gold" />
                  {confName}
                  <span className="badge bg-secondary ms-2" style={{ fontSize: '0.65em' }}>
                    {records.length}
                  </span>
                </h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover table-sm mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th />
                        <th>Name</th>
                        <th>Church</th>
                        <th>Component</th>
                        <th>Date of Passing</th>
                        <th>Age</th>
                        <th>Years in YPD</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((r) => (
                        <tr key={r.member_id}>
                          <td style={{ width: 40 }}>
                            <MemberAvatar photo={r.profile_photo_path} name={r.name} surname={r.surname_name} />
                          </td>
                          <td className="fw-semibold">
                            {r.surname_name}, {r.name}
                            {r.preferred_name && <small className="text-muted ms-1">“{r.preferred_name}”</small>}
                          </td>
                          <td className="small">{r.church_name || '—'}</td>
                          <td>
                            <span className="badge bg-secondary">{r.component || '—'}</span>
                          </td>
                          <td>{formatDate(r.date_of_passing)}</td>
                          <td>{r.age_at_passing ?? '—'}</td>
                          <td>{r.years_in_ypd ? `${r.years_in_ypd} yrs` : '—'}</td>
                          <td>
                            <ServiceBadge status={r.included_in_service} />
                          </td>
                          <td>
                            <Link to={`/admin/members/${r.member_id}`} className="btn btn-sm btn-outline-primary">
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ))}
        </>
      ) : (
        !isLoading &&
        !error && (
          <div className="text-center py-5 text-muted">
            <i className="fa-solid fa-file-circle-question fa-4x mb-3 d-block" />
            No records found for the selected filters.
            <br />
            <small>Adjust the year or approval status.</small>
          </div>
        )
      )}
    </>
  );
}
