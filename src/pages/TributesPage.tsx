import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import Pagination from '../components/Pagination';
import { Loading } from '../components/Loading';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { apiFetch, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate, formatNumber, truncate } from '../lib/format';
import type { Meta, Tribute } from '../lib/types';

interface TributesResponse {
  tributes: Tribute[];
  pendingCount: number;
  meta: Meta;
}

export default function TributesPage() {
  const { user } = useAuth();
  const isViewer = user?.role === 'viewer';
  const isSuperadmin = user?.role === 'superadmin';
  const confirm = useConfirm();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [approved, setApproved] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ approved: '' });

  const { data, isLoading, error } = useQuery({
    queryKey: ['tributes', filters, page],
    queryFn: () => apiFetch<TributesResponse>(`/tributes${qs({ ...filters, page })}`),
  });

  const moderate = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'approve' | 'reject' }) =>
      apiFetch<{ message: string }>(`/tributes/${id}`, { method: 'PATCH', body: { action } }),
    onSuccess: (res) => {
      toast.notify('success', res.message);
      queryClient.invalidateQueries({ queryKey: ['tributes'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Action failed.'),
  });

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setFilters({ approved });
  }

  async function onReject(t: Tribute) {
    const yes = await confirm({
      title: 'Reject tribute',
      message: 'Are you sure you want to delete "this tribute"?\n\nThis item will be moved to the Recycle Bin and can be restored by an administrator.',
      confirmLabel: 'Reject',
      danger: true,
    });
    if (yes) moderate.mutate({ id: t.tribute_id, action: 'reject' });
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-heart me-2" />
          Tributes
          {data && data.pendingCount > 0 && !isViewer && (
            <span className="badge bg-warning text-dark ms-2 align-middle" style={{ fontSize: '0.6em' }}>
              {data.pendingCount} pending
            </span>
          )}
        </h2>
      </div>

      {!isViewer && (
        <div className="card mg-card mb-4">
          <div className="card-body">
            <form className="row g-2 align-items-end" onSubmit={applyFilters}>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Approval Status</label>
                <select
                  className="form-select form-select-sm"
                  value={approved}
                  onChange={(e) => setApproved(e.target.value)}
                >
                  <option value="">All</option>
                  <option value="1">Approved</option>
                  <option value="0">Pending Review</option>
                </select>
              </div>
              <div className="col-auto">
                <button type="submit" className="btn btn-mg-primary btn-sm">
                  Filter
                </button>
              </div>
              {filters.approved !== '' && (
                <div className="col-auto">
                  <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={() => {
                      setApproved('');
                      setFilters({ approved: '' });
                      setPage(1);
                    }}
                  >
                    Clear
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {isLoading && <Loading />}
      {error && <div className="alert alert-danger">{error instanceof Error ? error.message : 'Could not load tributes.'}</div>}

      {data && (
        <>
          <p className="text-muted small mb-3">
            {formatNumber(data.meta.total)} tribute{data.meta.total !== 1 ? 's' : ''}
          </p>
          {data.tributes.length > 0 ? (
            <>
              <div className="row g-4">
                {data.tributes.map((t) => (
                  <div key={t.tribute_id} className="col-md-6 col-xl-4">
                    <div className={`card mg-card h-100${!t.is_approved ? ' border-warning' : ''}`}>
                      <div className="card-body">
                        <div className="d-flex align-items-center gap-2 mb-3">
                          <MemberAvatar
                            photo={t.profile_photo_path}
                            name={t.member_name || ''}
                            surname={t.member_surname || ''}
                            size={36}
                          />
                          <div>
                            <Link
                              to={`/admin/members/${t.member_id}`}
                              className="fw-semibold text-decoration-none small"
                            >
                              {t.member_name} {t.member_surname}
                            </Link>
                            {!t.is_approved && (
                              <span className="badge bg-warning text-dark ms-1" style={{ fontSize: '0.65rem' }}>
                                Pending
                              </span>
                            )}
                          </div>
                        </div>

                        <blockquote className="blockquote fst-italic mb-2" style={{ fontSize: '0.9rem', lineHeight: 1.6 }}>
                          “{truncate(t.tribute_text, 300)}”
                        </blockquote>

                        <footer className="blockquote-footer small mb-0">
                          {t.submitted_by_name}
                          {t.submitted_by_church ? `, ${t.submitted_by_church}` : ''}{' '}
                          {t.relationship && <em>({t.relationship})</em>}
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            {formatDate(t.created_at)}
                          </div>
                        </footer>
                      </div>

                      {!t.is_approved && isSuperadmin && (
                        <div className="card-footer bg-warning-subtle d-flex gap-2 py-2">
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            disabled={moderate.isPending}
                            onClick={() => moderate.mutate({ id: t.tribute_id, action: 'approve' })}
                          >
                            <i className="fa-solid fa-check me-1" />
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            disabled={moderate.isPending}
                            onClick={() => onReject(t)}
                          >
                            <i className="fa-solid fa-times me-1" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <Pagination meta={data.meta} onPage={setPage} />
              </div>
            </>
          ) : (
            <div className="text-center py-5 text-muted">
              <i className="fa-solid fa-heart-crack fa-4x mb-3 d-block" />
              No tributes found.
            </div>
          )}
        </>
      )}
    </>
  );
}
