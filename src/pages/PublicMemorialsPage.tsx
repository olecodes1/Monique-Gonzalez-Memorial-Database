import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import MemorialCard, { type DeceasedCardItem } from '../components/MemorialCard';
import Pagination from '../components/Pagination';
import { Loading } from '../components/Loading';
import { apiFetch, qs } from '../lib/api';
import { formatNumber } from '../lib/format';
import type { Meta } from '../lib/types';

interface PublicMemorialsResponse {
  deceased: DeceasedCardItem[];
  years: number[];
  conferences: { conference_id: number; conference_name: string }[];
  meta: Meta;
}

export default function PublicMemorialsPage() {
  const [search, setSearch] = useState('');
  const [year, setYear] = useState('');
  const [conferenceId, setConferenceId] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ search: '', year: '', conference_id: '' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['public', 'memorials', filters, page],
    queryFn: () =>
      apiFetch<PublicMemorialsResponse>(
        `/public${qs({ view: 'memorials', ...filters, page })}`,
      ),
  });

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setFilters({ search: search.trim(), year, conference_id: conferenceId });
  }

  function clearFilters() {
    setSearch('');
    setYear('');
    setConferenceId('');
    setPage(1);
    setFilters({ search: '', year: '', conference_id: '' });
  }

  const hasActive = Boolean(filters.search || filters.year || filters.conference_id);

  return (
    <>
      <div className="text-center mb-4">
        <h1 className="mg-page-title mb-1">
          <i className="fa-solid fa-cross me-2 text-gold" />
          In Memoriam
        </h1>
        <p className="text-muted mb-0">Remembering our departed members in the 19th Episcopal District YPD</p>
      </div>

      <div className="card mg-card mb-4">
        <div className="card-body">
          <form className="row g-2 align-items-end" onSubmit={applyFilters}>
            <div className="col-md-5">
              <label className="form-label small fw-semibold">Search</label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Name, church…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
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
            <div className="col-md-2 d-flex gap-2">
              <button type="submit" className="btn btn-mg-primary btn-sm flex-grow-1">
                Filter
              </button>
              {hasActive && (
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearFilters}>
                  Clear
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {isLoading && <Loading />}
      {error && (
        <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not load memorials.'}</div>
      )}

      {data && (
        <>
          <p className="text-muted small mb-3">
            {formatNumber(data.meta.total)} memorial{data.meta.total !== 1 ? 's' : ''}
          </p>
          {data.deceased.length > 0 ? (
            <>
              <div className="row g-4 mb-4">
                {data.deceased.map((d) => (
                  <div key={d.member_id} className="col-sm-6 col-md-4 col-xl-3">
                    <MemorialCard item={d} to={`/memorials/${d.member_id}`} showService={false} />
                  </div>
                ))}
              </div>
              <Pagination meta={data.meta} onPage={setPage} />
            </>
          ) : (
            <div className="text-center py-5 text-muted">
              <i className="fa-solid fa-inbox fa-4x mb-3 d-block" />
              No memorial records found.
            </div>
          )}
        </>
      )}
    </>
  );
}
