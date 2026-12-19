import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import { ServiceBadge } from '../components/StatusBadge';
import { Loading } from '../components/Loading';
import { useConfirm } from '../components/ConfirmDialog';
import { useToast } from '../components/Toast';
import { apiFetch, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { docTypeLabel, formatDate, truncate } from '../lib/format';
import type { DeceasedDetails, DocumentItem, MediaItem, Member, Tribute } from '../lib/types';

interface ProfileResponse {
  member: Member;
  deceased: DeceasedDetails | null;
}

export default function MemberProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();

  const isViewer = user?.role === 'viewer';
  const isSuperadmin = user?.role === 'superadmin';

  const memberQuery = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<ProfileResponse>(`/members/${id}`),
    enabled: Boolean(id),
  });

  const mediaQuery = useQuery({
    queryKey: ['media', 'member', id],
    queryFn: () => apiFetch<{ media: MediaItem[] }>(`/media${qs({ member_id: id })}`),
    enabled: Boolean(id),
  });

  const docsQuery = useQuery({
    queryKey: ['documents', 'member', id],
    queryFn: () => apiFetch<{ documents: DocumentItem[] }>(`/documents${qs({ member_id: id })}`),
    enabled: Boolean(id),
  });

  const tributesQuery = useQuery({
    queryKey: ['tributes', 'member', id],
    queryFn: () => apiFetch<{ tributes: Tribute[] }>(`/tributes${qs({ member_id: id })}`),
    enabled: Boolean(id),
  });

  const approveTribute = useMutation({
    mutationFn: (tributeId: number) =>
      apiFetch(`/tributes/${tributeId}`, { method: 'PATCH', body: { action: 'approve' } }),
    onSuccess: () => {
      toast.notify('success', 'Tribute approved and published.');
      queryClient.invalidateQueries({ queryKey: ['tributes', 'member', id] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Approval failed.'),
  });

  const approveService = useMutation({
    mutationFn: (d: DeceasedDetails) =>
      apiFetch(`/members/${id}/deceased`, {
        method: 'PUT',
        body: {
          date_of_passing: d.date_of_passing,
          place_of_passing: d.place_of_passing,
          cause_of_passing: d.cause_of_passing,
          date_of_funeral: d.date_of_funeral,
          place_of_funeral: d.place_of_funeral,
          officiating_minister: d.officiating_minister,
          age_at_passing: d.age_at_passing,
          years_in_ypd: d.years_in_ypd,
          roles_held: d.roles_held,
          achievements: d.achievements,
          tribute_summary: d.tribute_summary,
          memorial_year: d.memorial_year,
          included_in_service: 'Yes',
        },
      }),
    onSuccess: () => {
      toast.notify('success', 'Member approved for the memorial service.');
      queryClient.invalidateQueries({ queryKey: ['member', id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Approval failed.'),
  });

  const deleteMedia = useMutation({
    mutationFn: (mediaId: number) => apiFetch(`/media/${mediaId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.notify('success', 'Media item removed.');
      queryClient.invalidateQueries({ queryKey: ['media', 'member', id] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Remove failed.'),
  });

  const deleteDoc = useMutation({
    mutationFn: (docId: number) => apiFetch(`/documents/${docId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.notify('success', 'Document removed.');
      queryClient.invalidateQueries({ queryKey: ['documents', 'member', id] });
    },
    onError: (err) => toast.notify('error', err instanceof Error ? err.message : 'Remove failed.'),
  });

  if (memberQuery.isLoading) return <Loading />;
  if (memberQuery.error || !memberQuery.data?.member) {
    return (
      <div className="alert alert-danger">
        {memberQuery.error instanceof Error ? memberQuery.error.message : 'Member not found.'}
      </div>
    );
  }

  const { member, deceased } = memberQuery.data;
  const mediaItems = mediaQuery.data?.media ?? [];
  const documents = docsQuery.data?.documents ?? [];
  const tributes = tributesQuery.data?.tributes ?? [];
  const serviceStatus = deceased?.included_in_service ?? 'Pending';

  async function onRemoveMedia(m: MediaItem) {
    const yes = await confirm({
      title: 'Remove media',
      message: `Are you sure you want to delete "this media item"?\n\nThis item will be moved to the Recycle Bin and can be restored by an administrator.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (yes) deleteMedia.mutate(m.media_id);
  }

  async function onRemoveDoc(doc: DocumentItem) {
    const yes = await confirm({
      title: 'Remove document',
      message: `Are you sure you want to delete "this media item"?\n\nThis item will be moved to the Recycle Bin and can be restored by an administrator.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (yes) deleteDoc.mutate(doc.document_id);
  }

  return (
    <>
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb small mb-0">
          <li className="breadcrumb-item">
            <Link to="/admin/deceased">Deceased</Link>
          </li>
          <li className="breadcrumb-item active">
            {member.name} {member.surname_name}
          </li>
        </ol>
      </nav>

      {!isViewer && (
        <div className="d-flex gap-2 mb-4 flex-wrap">
          <Link to={`/admin/members/${id}/edit`} className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-user-pen me-1" />
            Edit Member Info
          </Link>
          <Link to={`/admin/members/${id}/deceased`} className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-pen me-1" />
            Edit Deceased Details
          </Link>
          <Link to={`/admin/members/${id}/media/new`} className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-camera me-1" />
            Add Media
          </Link>
          <Link to={`/admin/members/${id}/documents/new`} className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-file-pdf me-1" />
            Add Document
          </Link>
          <Link to={`/admin/members/${id}/tributes/new`} className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-heart me-1" />
            Add Tribute
          </Link>
          {isSuperadmin && serviceStatus === 'Pending' && deceased && (
            <button
              type="button"
              className="btn btn-sm btn-success"
              disabled={approveService.isPending}
              onClick={() => approveService.mutate(deceased)}
            >
              <i className="fa-solid fa-check me-1" />
              Approve for Service
            </button>
          )}
        </div>
      )}

      {/* MEMORIAL CARD */}
      <div className="card mg-card mb-4">
        <div className="card-body">
          <div className="row align-items-start g-4">
            <div className="col-md-3 text-center">
              {member.profile_photo_path ? (
                <img
                  src={member.profile_photo_path}
                  alt={`${member.name} ${member.surname_name}`}
                  className="img-fluid rounded shadow mb-3"
                  style={{ maxHeight: 280, width: '100%', objectFit: 'cover' }}
                />
              ) : (
                <MemberAvatar photo={null} name={member.name} surname={member.surname_name} size={180} />
              )}
              <div className="mt-2">
                <ServiceBadge status={serviceStatus} className="fs-6 px-3 py-2" />
              </div>
              {deceased?.memorial_year && (
                <div className="text-muted small mt-1">Memorial {deceased.memorial_year}</div>
              )}
            </div>

            <div className="col-md-9">
              <h2 className="mg-profile-name">
                {member.name} {member.surname_name}
                {member.preferred_name && (
                  <small className="text-muted fs-5 ms-2">“{member.preferred_name}”</small>
                )}
              </h2>

              <div className="row g-2 mt-1 mb-3">
                {member.dob && (
                  <div className="col-auto">
                    <span className="badge bg-light text-dark border">
                      <i className="fa-solid fa-cake-candles me-1" />
                      Born {formatDate(member.dob)}
                    </span>
                  </div>
                )}
                {deceased?.date_of_passing && (
                  <div className="col-auto">
                    <span className="badge bg-dark">
                      <i className="fa-solid fa-cross me-1" />
                      Passed {formatDate(deceased.date_of_passing)}
                    </span>
                  </div>
                )}
                {deceased?.age_at_passing && (
                  <div className="col-auto">
                    <span className="badge bg-secondary">Age {deceased.age_at_passing}</span>
                  </div>
                )}
                {member.component && (
                  <div className="col-auto">
                    <span className="badge bg-primary">{member.component}</span>
                  </div>
                )}
              </div>

              <div className="row g-3">
                <div className="col-md-6">
                  <table className="table table-sm table-borderless small mb-0">
                    <tbody>
                      <tr>
                        <th className="text-muted" style={{ width: '40%' }}>Church</th>
                        <td>{member.church_name || '—'}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Conference</th>
                        <td>{member.conference_name || '—'}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Area</th>
                        <td>{member.area_name || '—'}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Joined YPD</th>
                        <td>{member.joined_ypd || '—'}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Years in YPD</th>
                        <td>{deceased?.years_in_ypd ? `${deceased.years_in_ypd} years` : '—'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="col-md-6">
                  <table className="table table-sm table-borderless small mb-0">
                    <tbody>
                      <tr>
                        <th className="text-muted" style={{ width: '45%' }}>Place of Passing</th>
                        <td>{deceased?.place_of_passing || '—'}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Date of Funeral</th>
                        <td>{formatDate(deceased?.date_of_funeral)}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Place of Funeral</th>
                        <td>{deceased?.place_of_funeral || '—'}</td>
                      </tr>
                      <tr>
                        <th className="text-muted">Officiating</th>
                        <td>{deceased?.officiating_minister || '—'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* OFFICIAL TRIBUTE */}
      {deceased?.tribute_summary && (
        <div className="card mg-card mb-4 border-start border-4 border-gold">
          <div className="card-body">
            <h5 className="mb-3">
              <i className="fa-solid fa-quote-left me-2 text-gold" />
              Official Tribute
            </h5>
            <blockquote className="blockquote fst-italic mb-0" style={{ fontSize: '1.05rem', lineHeight: 1.7, whiteSpace: 'pre-line' }}>
              {deceased.tribute_summary}
            </blockquote>
          </div>
        </div>
      )}

      {/* ROLES & ACHIEVEMENTS */}
      {(deceased?.roles_held || deceased?.achievements) && (
        <div className="row g-4 mb-4">
          {deceased?.roles_held && (
            <div className="col-md-6">
              <div className="card mg-card h-100">
                <div className="card-header">
                  <h6 className="mb-0">
                    <i className="fa-solid fa-medal me-2" />
                    Roles Held
                  </h6>
                </div>
                <div className="card-body small" style={{ whiteSpace: 'pre-line' }}>
                  {deceased.roles_held}
                </div>
              </div>
            </div>
          )}
          {deceased?.achievements && (
            <div className="col-md-6">
              <div className="card mg-card h-100">
                <div className="card-header">
                  <h6 className="mb-0">
                    <i className="fa-solid fa-star me-2" />
                    Achievements
                  </h6>
                </div>
                <div className="card-body small" style={{ whiteSpace: 'pre-line' }}>
                  {deceased.achievements}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MEDIA */}
      {mediaItems.length > 0 && (
        <div className="card mg-card mb-4">
          <div className="card-header d-flex justify-content-between align-items-center">
            <h5 className="mb-0">
              <i className="fa-solid fa-images me-2" />
              Gallery
            </h5>
            {!isViewer && (
              <Link to={`/admin/members/${id}/media/new`} className="btn btn-sm btn-outline-secondary">
                <i className="fa-solid fa-plus me-1" />
                Add
              </Link>
            )}
          </div>
          <div className="card-body">
            <div className="row g-2">
              {mediaItems.map((mi) => (
                <div key={mi.media_id} className="col-6 col-md-3">
                  {mi.media_type === 'image' ? (
                    <a href={mi.file_path} target="_blank" rel="noreferrer" title={mi.title}>
                      <img
                        src={mi.file_path}
                        alt={mi.title}
                        className="img-fluid rounded"
                        style={{ height: 140, width: '100%', objectFit: 'cover' }}
                      />
                    </a>
                  ) : (
                    <a href={mi.file_path} target="_blank" rel="noreferrer" className="text-decoration-none">
                      <div
                        className="bg-dark rounded d-flex align-items-center justify-content-center text-white"
                        style={{ height: 140 }}
                      >
                        <div className="text-center">
                          <i className="fa-solid fa-film fa-2x mb-1 d-block" />
                          <small>{mi.title}</small>
                        </div>
                      </div>
                    </a>
                  )}
                  {mi.caption && <p className="small text-muted mt-1 mb-0">{truncate(mi.caption, 60)}</p>}
                  {!isViewer && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger mt-1 w-100"
                      onClick={() => onRemoveMedia(mi)}
                    >
                      <i className="fa-solid fa-trash fa-xs me-1" />
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DOCUMENTS */}
      {documents.length > 0 && (
        <div className="card mg-card mb-4">
          <div className="card-header d-flex justify-content-between align-items-center">
            <h5 className="mb-0">
              <i className="fa-solid fa-file-lines me-2" />
              Documents
            </h5>
            {!isViewer && (
              <Link to={`/admin/members/${id}/documents/new`} className="btn btn-sm btn-outline-secondary">
                <i className="fa-solid fa-plus me-1" />
                Upload
              </Link>
            )}
          </div>
          <div className="card-body p-0">
            <ul className="list-group list-group-flush">
              {documents.map((doc) => (
                <li key={doc.document_id} className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div>
                    <i className="fa-solid fa-file-pdf text-danger me-2" />
                    <strong>{doc.title}</strong>
                    <span className="badge bg-secondary ms-2">{docTypeLabel(doc.document_type)}</span>
                    {doc.description && <div className="small text-muted">{doc.description}</div>}
                  </div>
                  <div className="d-flex gap-2">
                    <a href={doc.file_path} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                      <i className="fa-solid fa-download me-1" />
                      Open
                    </a>
                    {!isViewer && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => onRemoveDoc(doc)}
                        title="Remove document"
                      >
                        <i className="fa-solid fa-trash" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TRIBUTES */}
      <div className="card mg-card mb-4">
        <div className="card-header d-flex justify-content-between align-items-center">
          <h5 className="mb-0">
            <i className="fa-solid fa-heart me-2 text-gold" />
            Tributes
            {tributes.length > 0 && <span className="badge bg-secondary ms-2">{tributes.length}</span>}
          </h5>
          <Link to={`/admin/members/${id}/tributes/new`} className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-plus me-1" />
            Add Tribute
          </Link>
        </div>
        <div className="card-body">
          {tributes.length > 0 ? (
            tributes.map((t) => (
              <div key={t.tribute_id}>
                <div className="mg-tribute-block mb-3">
                  <blockquote className="blockquote fst-italic mb-1" style={{ whiteSpace: 'pre-line' }}>
                    “{t.tribute_text}”
                  </blockquote>
                  <footer className="blockquote-footer mb-0">
                    {t.submitted_by_name}
                    {t.submitted_by_church ? `, ${t.submitted_by_church}` : ''}{' '}
                    {t.relationship && <span className="text-muted">({t.relationship})</span>}{' '}
                    {!t.is_approved && !isViewer && (
                      <span className="badge bg-warning text-dark ms-2">Pending approval</span>
                    )}
                  </footer>
                  {!isViewer && !t.is_approved && isSuperadmin && (
                    <button
                      type="button"
                      className="btn btn-sm btn-success mt-2"
                      disabled={approveTribute.isPending}
                      onClick={() => approveTribute.mutate(t.tribute_id)}
                    >
                      <i className="fa-solid fa-check me-1" />
                      Approve
                    </button>
                  )}
                </div>
                <hr className="my-3" />
              </div>
            ))
          ) : (
            <p className="text-muted text-center py-3 mb-0">No tributes yet. Be the first to add one.</p>
          )}
        </div>
      </div>
    </>
  );
}
