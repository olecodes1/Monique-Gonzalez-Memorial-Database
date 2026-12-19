import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import MemorialCard, { type DeceasedCardItem } from '../components/MemorialCard';
import Pagination from '../components/Pagination';
import { Loading } from '../components/Loading';
import { apiFetch, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatNumber } from '../lib/format';
import type { Conference, Meta } from '../lib/types';

interface DeceasedResponse {
  deceased: DeceasedCardItem[];
  years: number[];
  meta: Meta;
}

export default function DeceasedPage() {
  const { user } = useAuth();
  const isConfAdmin = user?.role === 'conference_admin';
  const isViewer = user?.role === 'viewer';

  const [search, setSearch] = useState('');
  const [conferenceId, setConferenceId] = useState('');
  const [year, setYear] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ search: '', conference_id: '', year: '', status: '' });

  const { data: conferences = [] } = useQuery({
    queryKey: ['conferences'],
    queryFn: () => apiFetch<Conference[]>('/conferences'),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['deceased', filters, page],
    queryFn: () => apiFetch<DeceasedResponse>(`/deceased${qs({ ...filters, page })}`),
  });

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setFilters({ search: search.trim(), conference_id: conferenceId, year, status });
  }

  function clearFilters() {
    setSearch('');
    setConferenceId('');
    setYear('');
    setStatus('');
    setPage(1);
    setFilters({ search: '', conference_id: '', year: '', status: '' });
  }

  const hasActive = Boolean(filters.search || filters.year || filters.status || (filters.conference_id && !isConfAdmin));

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-cross me-2" />
          Deceased Members
        </h2>
        {!isViewer && (
          <Link to="/admin/memorial/new" className="btn btn-mg-primary btn-sm">
            <i className="fa-solid fa-plus me-1" />
            Add Deceased Member
          </Link>
        )}
      </div>

      <div className="card mg-card mb-4">
        <div className="card-body">
          <form className="row g-2 align-items-end" onSubmit={applyFilters}>
            <div className="col-md-3">
              <label className="form-label small fw-semibold">Search</label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Name, church…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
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
                  {conferences.map((c) => (
                    <option key={c.conference_id} value={c.conference_id}>
                      {c.conference_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Memorial Year</label>
              <select className="form-select form-select-sm" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">All Years</option>
                {(data?.years ?? []).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Service Status</label>
              <select className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All</option>
                <option value="Yes">Approved</option>
                <option value="Pending">Pending</option>
                <option value="No">Excluded</option>
              </select>
            </div>
            <div className="col-md-1">
              <button type="submit" className="btn btn-mg-primary btn-sm w-100">
                Filter
              </button>
            </div>
            {hasActive && (
              <div className="col-auto">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearFilters}>
                  Clear
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      {isLoading && <Loading />}
      {error && (
        <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not load records.'}</div>
      )}

      {data && (
        <>
          <p className="text-muted small mb-3">
            {formatNumber(data.meta.total)} record{data.meta.total !== 1 ? 's' : ''} found
          </p>
          {data.deceased.length > 0 ? (
            <>
              <div className="row g-4 mb-4">
                {data.deceased.map((d) => (
                  <div key={d.member_id} className="col-sm-6 col-md-4 col-xl-3">
                    <MemorialCard item={d} to={`/admin/members/${d.member_id}`} />
                  </div>
                ))}
              </div>
              <Pagination meta={data.meta} onPage={setPage} />
            </>
          ) : (
            <div className="text-center py-5 text-muted">
              <i className="fa-solid fa-inbox fa-4x mb-3 d-block" />
              No deceased member records found.
            </div>
          )}
        </>
      )}
    </>
  );
}
