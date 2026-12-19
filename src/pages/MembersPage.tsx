import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import Pagination from '../components/Pagination';
import { StatusBadge } from '../components/StatusBadge';
import { Loading } from '../components/Loading';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { apiFetch, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatNumber } from '../lib/format';
import type { Conference, Member, Meta } from '../lib/types';

interface MembersResponse {
  members: Member[];
  meta: Meta;
}

const PAGE_SIZE = 25;

export default function MembersPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();

  const isSuperadmin = user?.role === 'superadmin';
  const isConfAdmin = user?.role === 'conference_admin';
  const isViewer = user?.role === 'viewer';

  const [search, setSearch] = useState('');
  const [conferenceId, setConferenceId] = useState('');
  const [status, setStatus] = useState('');
  const [component, setComponent] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ search: '', conference_id: '', status: '', component: '' });

  const { data: conferences = [] } = useQuery({
    queryKey: ['conferences'],
    queryFn: () => apiFetch<Conference[]>('/conferences'),
  });

  const query = qs({ ...filters, page, per_page: PAGE_SIZE });
  const { data, isLoading, error } = useQuery({
    queryKey: ['members', filters, page],
    queryFn: () => apiFetch<MembersResponse>(`/members${query}`),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/members/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.notify('success', 'Member moved to recycle bin.');
      queryClient.invalidateQueries({ queryKey: ['members'] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Delete failed.'),
  });

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setFilters({ search: search.trim(), conference_id: conferenceId, status, component });
  }

  function clearFilters() {
    setSearch('');
    setConferenceId('');
    setStatus('');
    setComponent('');
    setPage(1);
    setFilters({ search: '', conference_id: '', status: '', component: '' });
  }

  const hasActiveFilters =
    Boolean(filters.search || filters.status || filters.component || (filters.conference_id && !isConfAdmin));

  async function onDelete(m: Member) {
    const name = `${m.name} ${m.surname_name}`;
    const yes = await confirm({
      title: 'Delete member',
      message: `Are you sure you want to delete "${name}"?\n\nThis item will be moved to the Recycle Bin and can be restored by an administrator.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (yes) deleteMutation.mutate(m.member_id);
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-users me-2" />
          Member Registry
        </h2>
        {!isViewer && (
          <Link to="/members/new" className="btn btn-mg-primary btn-sm">
            <i className="fa-solid fa-plus me-1" />
            Add Member
          </Link>
        )}
      </div>

      <div className="card mg-card mb-4">
        <div className="card-body">
          <form className="row g-2 align-items-end" onSubmit={applyFilters}>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Search</label>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Name, surname, member no, church…"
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
              <label className="form-label small fw-semibold">Status</label>
              <select className="form-select form-select-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All</option>
                {['Active', 'Inactive', 'Deceased', 'Unknown'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <label className="form-label small fw-semibold">Component</label>
              <select
                className="form-select form-select-sm"
                value={component}
                onChange={(e) => setComponent(e.target.value)}
              >
                <option value="">All</option>
                <option value="MB">Mite Box</option>
                <option value="AS">Amos Society</option>
                <option value="Y">Youth</option>
                <option value="YA">Young Adults</option>
              </select>
            </div>
            <div className="col-md-1">
              <button type="submit" className="btn btn-mg-primary btn-sm w-100">
                Filter
              </button>
            </div>
            {hasActiveFilters && (
              <div className="col-auto">
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={clearFilters}>
                  Clear
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      <div className="card mg-card">
        <div className="card-header d-flex justify-content-between align-items-center flex-wrap gap-2">
          <span className="small">
            {formatNumber(data?.meta.total ?? 0)} member{(data?.meta.total ?? 0) !== 1 ? 's' : ''} found
          </span>
          {data && <Pagination meta={data.meta} onPage={setPage} />}
        </div>
        <div className="card-body p-0">
          {isLoading && <Loading />}
          {error && (
            <div className="alert alert-danger m-3 mb-0">
              {error instanceof Error ? error.message : 'Could not load members.'}
            </div>
          )}
          {data && data.members.length > 0 ? (
            <div className="table-responsive">
              <table className="table table-hover table-sm mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th />
                    <th>Name</th>
                    <th>Member No.</th>
                    <th>Church</th>
                    <th>Conference</th>
                    <th>Component</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((m) => (
                    <tr key={m.member_id}>
                      <td style={{ width: 40 }}>
                        <MemberAvatar photo={m.profile_photo_path} name={m.name} surname={m.surname_name} />
                      </td>
                      <td className="fw-semibold">
                        {m.surname_name}, {m.name}
                        {m.preferred_name && <small className="text-muted ms-1">“{m.preferred_name}”</small>}
                      </td>
                      <td className="text-muted small">{m.member_no || '—'}</td>
                      <td className="small">{m.church_name || '—'}</td>
                      <td className="small">{m.conference_name || '—'}</td>
                      <td>
                        <span className="badge bg-secondary">{m.component || '—'}</span>
                      </td>
                      <td>
                        <StatusBadge status={m.current_status} />
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          {m.current_status === 'Deceased' && (
                            <Link to={`/members/${m.member_id}`} className="btn btn-outline-primary" title="View Profile">
                              <i className="fa-solid fa-eye" />
                            </Link>
                          )}
                          {!isViewer && (
                            <>
                              <Link
                                to={`/members/${m.member_id}/edit`}
                                className="btn btn-outline-secondary"
                                title="Edit"
                              >
                                <i className="fa-solid fa-pen" />
                              </Link>
                              {m.current_status !== 'Deceased' && (
                                <Link
                                  to={`/members/${m.member_id}/deceased`}
                                  className="btn btn-outline-dark"
                                  title="Mark as Deceased"
                                >
                                  <i className="fa-solid fa-cross" />
                                </Link>
                              )}
                              {isSuperadmin && (
                                <button
                                  type="button"
                                  className="btn btn-outline-danger"
                                  title="Delete"
                                  disabled={deleteMutation.isPending}
                                  onClick={() => onDelete(m)}
                                >
                                  <i className="fa-solid fa-trash" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            !isLoading &&
            !error && (
              <div className="p-5 text-center text-muted">
                <i className="fa-solid fa-users-slash fa-3x mb-3 d-block" />
                No members found matching your criteria.
              </div>
            )
          )}
        </div>
        {data && data.meta.total_pages > 1 && (
          <div className="card-footer">
            <Pagination meta={data.meta} onPage={setPage} />
          </div>
        )}
      </div>
    </>
  );
}
