import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import { StatusBadge } from '../components/StatusBadge';
import { Loading } from '../components/Loading';
import { apiFetch, qs } from '../lib/api';
import { docTypeLabel, truncate } from '../lib/format';
import type { SearchData } from '../lib/types';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = (searchParams.get('q') || '').trim();
  const [input, setInput] = useState(q);

  useEffect(() => {
    setInput(q);
  }, [q]);

  const enabled = Array.from(q).length >= 2;
  const { data, isLoading, error } = useQuery({
    queryKey: ['search', q],
    queryFn: () => apiFetch<SearchData>(`/search${qs({ q })}`),
    enabled,
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = input.trim();
    if (value) setSearchParams({ q: value });
    else setSearchParams({});
  }

  const total = data ? data.members.length + data.tributes.length + data.documents.length : 0;

  return (
    <>
      <div className="mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-magnifying-glass me-2" />
          Search
        </h2>
      </div>

      <div className="card mg-card mb-4" style={{ maxWidth: 600 }}>
        <div className="card-body">
          <form className="d-flex gap-2" onSubmit={onSubmit}>
            <input
              type="text"
              className="form-control"
              autoFocus
              placeholder="Search members, tributes, documents…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="btn btn-mg-primary" aria-label="Search">
              <i className="fa-solid fa-magnifying-glass" />
            </button>
          </form>
        </div>
      </div>

      {q && Array.from(q).length < 2 && (
        <div className="alert alert-warning">Please enter at least 2 characters to search.</div>
      )}

      {enabled && isLoading && <Loading />}
      {enabled && error && (
        <div className="alert alert-danger">{error instanceof Error ? error.message : 'Search failed.'}</div>
      )}

      {enabled && data && (
        <>
          <p className="text-muted small mb-4">
            {total} result{total !== 1 ? 's' : ''} for “<strong>{q}</strong>”
          </p>

          {data.members.length > 0 && (
            <div className="card mg-card mb-4">
              <div className="card-header">
                <h5 className="mb-0">
                  <i className="fa-solid fa-users me-2" />
                  Members
                  <span className="badge bg-secondary ms-2" style={{ fontSize: '0.65em' }}>
                    {data.members.length}
                  </span>
                </h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover table-sm mb-0 align-middle">
                    <tbody>
                      {data.members.map((m) => (
                        <tr key={m.member_id}>
                          <td style={{ width: 40 }}>
                            <MemberAvatar photo={m.profile_photo_path} name={m.name} surname={m.surname_name} />
                          </td>
                          <td className="fw-semibold">
                            {m.surname_name}, {m.name}
                          </td>
                          <td className="small text-muted">{m.church_name || ''}</td>
                          <td className="small text-muted">{m.conference_name || ''}</td>
                          <td>
                            <StatusBadge status={m.current_status} />
                          </td>
                          <td className="text-end">
                            {m.current_status === 'Deceased' ? (
                              <Link to={`/members/${m.member_id}`} className="btn btn-sm btn-outline-primary">
                                Profile
                              </Link>
                            ) : (
                              <Link to={`/members/${m.member_id}/edit`} className="btn btn-sm btn-outline-secondary">
                                Edit
                              </Link>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {data.tributes.length > 0 && (
            <div className="card mg-card mb-4">
              <div className="card-header">
                <h5 className="mb-0">
                  <i className="fa-solid fa-heart me-2" />
                  Tributes
                  <span className="badge bg-secondary ms-2" style={{ fontSize: '0.65em' }}>
                    {data.tributes.length}
                  </span>
                </h5>
              </div>
              <div className="card-body">
                {data.tributes.map((t) => (
                  <div key={t.tribute_id} className="mb-3 pb-3 border-bottom">
                    <div className="small fw-semibold mb-1">
                      Re:{' '}
                      <Link to={`/members/${t.member_id}`}>
                        {t.member_name} {t.member_surname}
                      </Link>{' '}
                      — by {t.submitted_by_name}
                    </div>
                    <p className="fst-italic small text-muted mb-0">“{truncate(t.tribute_text, 200)}”</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.documents.length > 0 && (
            <div className="card mg-card mb-4">
              <div className="card-header">
                <h5 className="mb-0">
                  <i className="fa-solid fa-file-pdf me-2" />
                  Documents
                  <span className="badge bg-secondary ms-2" style={{ fontSize: '0.65em' }}>
                    {data.documents.length}
                  </span>
                </h5>
              </div>
              <div className="list-group list-group-flush">
                {data.documents.map((d) => (
                  <div key={d.document_id} className="list-group-item">
                    <i className="fa-solid fa-file-pdf text-danger me-2" />
                    <strong>{d.title}</strong>
                    <span className="badge bg-secondary ms-2">{docTypeLabel(d.document_type)}</span>
                    <div className="small text-muted">
                      <Link to={`/members/${d.member_id}`}>
                        {d.member_name} {d.member_surname}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {total === 0 && (
            <div className="text-center py-5 text-muted">
              <i className="fa-solid fa-magnifying-glass fa-4x mb-3 d-block" />
              No results found for “{q}”.
            </div>
          )}
        </>
      )}
    </>
  );
}
