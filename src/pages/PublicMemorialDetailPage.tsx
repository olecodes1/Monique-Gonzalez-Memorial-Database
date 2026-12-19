import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import { Loading } from '../components/Loading';
import { apiFetch } from '../lib/api';
import { docTypeLabel, formatDate } from '../lib/format';

interface PublicMember {
  member_id: number;
  name: string;
  surname_name: string;
  preferred_name: string | null;
  dob: string | null;
  component: string | null;
  joined_ypd: string | null;
  church_name: string | null;
  area_name: string | null;
  profile_photo_path: string | null;
  conference_name: string | null;
}

interface PublicDeceased {
  date_of_passing: string | null;
  place_of_passing: string | null;
  date_of_funeral: string | null;
  place_of_funeral: string | null;
  officiating_minister: string | null;
  age_at_passing: number | null;
  years_in_ypd: number | null;
  roles_held: string | null;
  achievements: string | null;
  tribute_summary: string | null;
  memorial_year: number | null;
  included_in_service: string;
}

interface PublicTribute {
  tribute_id: number;
  submitted_by_name: string;
  submitted_by_church: string | null;
  submitted_by_conference: string | null;
  relationship: string | null;
  tribute_text: string;
  created_at: string;
}

interface PublicMedia {
  media_id: number;
  title: string;
  media_type: 'image' | 'video';
  category: string | null;
  caption: string | null;
  file_path: string;
  taken_date: string | null;
}

interface PublicDocument {
  document_id: number;
  document_type: string;
  title: string;
  description: string | null;
  file_path: string;
}

interface PublicMemorialResponse {
  member: PublicMember;
  deceased: PublicDeceased | null;
  tributes: PublicTribute[];
  media: PublicMedia[];
  documents: PublicDocument[];
}

const DISTRICT_MESSAGE =
  'The 19th Episcopal District YPD extends our deepest condolences to the family and loved ones of this beloved member. We pray that God will comfort you, give you peace, and hold you close in this time of sorrow. Their service and love will always be remembered among us.';

const MAX_CHARS = 1500;

export default function PublicMemorialDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['public', 'memorial', id],
    queryFn: () => apiFetch<PublicMemorialResponse>(`/public?view=memorial&id=${id}`),
    enabled: Boolean(id),
  });

  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [church, setChurch] = useState('');
  const [conference, setConference] = useState('');
  const [text, setText] = useState('');
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState('');

  const submitTribute = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/public?view=tribute', {
        method: 'POST',
        body: {
          member_id: Number(id),
          submitted_by_name: name.trim(),
          relationship: relationship.trim() || null,
          submitted_by_church: church.trim() || null,
          submitted_by_conference: conference.trim() || null,
          tribute_text: text.trim(),
        },
      }),
    onSuccess: (res) => {
      setSubmitted(res.message);
      setName('');
      setRelationship('');
      setChurch('');
      setConference('');
      setText('');
      queryClient.invalidateQueries({ queryKey: ['public', 'comfort'] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Could not send your message. Please try again.');
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSubmitted('');
    if (!name.trim()) {
      setFormError('Please enter your name.');
      return;
    }
    if (!text.trim()) {
      setFormError('Please write a short message.');
      return;
    }
    if (Array.from(text).length > MAX_CHARS) {
      setFormError(`Your message must not exceed ${MAX_CHARS} characters.`);
      return;
    }
    submitTribute.mutate();
  }

  if (isLoading) return <Loading />;
  if (error || !data?.member) {
    return (
      <div className="alert alert-danger">
        {error instanceof Error ? error.message : 'Memorial not found.'}{' '}
        <Link to="/memorials">Back to In Memoriam</Link>
      </div>
    );
  }

  const { member, deceased, tributes, media, documents } = data;
  const fullName = `${member.name} ${member.surname_name}`;
  const images = media.filter((m) => m.media_type === 'image');
  const videos = media.filter((m) => m.media_type === 'video');

  return (
    <div className="public-memorial">
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb small mb-0">
          <li className="breadcrumb-item">
            <Link to="/">Home</Link>
          </li>
          <li className="breadcrumb-item">
            <Link to="/memorials">In Memoriam</Link>
          </li>
          <li className="breadcrumb-item active">{fullName}</li>
        </ol>
      </nav>

      <div className="card mg-card mb-4">
        <div className="card-body">
          <div className="row align-items-start g-4">
            <div className="col-md-3 text-center">
              {member.profile_photo_path ? (
                <img
                  src={member.profile_photo_path}
                  alt={fullName}
                  className="img-fluid rounded shadow mb-3"
                  style={{ maxHeight: 320, width: '100%', objectFit: 'cover' }}
                />
              ) : (
                <MemberAvatar photo={null} name={member.name} surname={member.surname_name} size={180} />
              )}
              {deceased?.memorial_year && (
                <div className="text-muted small mt-2">Memorial {deceased.memorial_year}</div>
              )}
            </div>
            <div className="col-md-9">
              <h1 className="mg-profile-name">
                {fullName}
                {member.preferred_name && (
                  <small className="text-muted fs-5 ms-2">&ldquo;{member.preferred_name}&rdquo;</small>
                )}
              </h1>
              <div className="d-flex flex-wrap gap-2 mb-3">
                {member.dob && (
                  <span className="badge bg-light text-dark border">
                    <i className="fa-solid fa-cake-candles me-1" />
                    Born {formatDate(member.dob)}
                  </span>
                )}
                {deceased?.date_of_passing && (
                  <span className="badge bg-dark">
                    <i className="fa-solid fa-cross me-1" />
                    Passed {formatDate(deceased.date_of_passing)}
                  </span>
                )}
                {deceased?.age_at_passing && (
                  <span className="badge bg-secondary">Age {deceased.age_at_passing}</span>
                )}
                {member.component && <span className="badge bg-primary">{member.component}</span>}
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <table className="table table-sm table-borderless small mb-0">
                    <tbody>
                      {member.conference_name && (
                        <tr>
                          <th className="text-muted" style={{ width: '40%' }}>Conference</th>
                          <td>{member.conference_name}</td>
                        </tr>
                      )}
                      {member.church_name && (
                        <tr>
                          <th className="text-muted">Church</th>
                          <td>{member.church_name}</td>
                        </tr>
                      )}
                      {member.area_name && (
                        <tr>
                          <th className="text-muted">Area</th>
                          <td>{member.area_name}</td>
                        </tr>
                      )}
                      {deceased?.years_in_ypd ? (
                        <tr>
                          <th className="text-muted">Years in YPD</th>
                          <td>{deceased.years_in_ypd} years</td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
                <div className="col-md-6">
                  <table className="table table-sm table-borderless small mb-0">
                    <tbody>
                      {deceased?.place_of_passing && (
                        <tr>
                          <th className="text-muted" style={{ width: '45%' }}>Place of Passing</th>
                          <td>{deceased.place_of_passing}</td>
                        </tr>
                      )}
                      {deceased?.date_of_funeral && (
                        <tr>
                          <th className="text-muted">Date of Funeral</th>
                          <td>{formatDate(deceased.date_of_funeral)}</td>
                        </tr>
                      )}
                      {deceased?.place_of_funeral && (
                        <tr>
                          <th className="text-muted">Place of Funeral</th>
                          <td>{deceased.place_of_funeral}</td>
                        </tr>
                      )}
                      {deceased?.officiating_minister && (
                        <tr>
                          <th className="text-muted">Officiating</th>
                          <td>{deceased.officiating_minister}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {deceased?.tribute_summary && (
                <blockquote className="blockquote fst-italic mb-0" style={{ whiteSpace: 'pre-line' }}>
                  &ldquo;{deceased.tribute_summary}&rdquo;
                </blockquote>
              )}
            </div>
          </div>
        </div>
      </div>

      {(deceased?.roles_held || deceased?.achievements) && (
        <div className="row g-4 mb-4">
          {deceased?.roles_held && (
            <div className="col-md-6">
              <div className="card mg-card h-100">
                <div className="card-header">
                  <h5 className="mb-0">
                    <i className="fa-solid fa-medal me-2 text-gold" />
                    Roles Held
                  </h5>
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
                  <h5 className="mb-0">
                    <i className="fa-solid fa-star me-2 text-gold" />
                    Achievements
                  </h5>
                </div>
                <div className="card-body small" style={{ whiteSpace: 'pre-line' }}>
                  {deceased.achievements}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="card mg-card mb-4 border-start border-4 border-gold">
        <div className="card-body">
          <h5 className="mb-2">
            <i className="fa-solid fa-dove me-2 text-gold" />
            A Message from the 19th Episcopal District YPD
          </h5>
          <p className="mb-0">{DISTRICT_MESSAGE}</p>
        </div>
      </div>

      {images.length > 0 && (
        <div className="card mg-card mb-4">
          <div className="card-header">
            <h5 className="mb-0">
              <i className="fa-solid fa-images me-2 text-gold" />
              Memories &amp; Photographs
            </h5>
          </div>
          <div className="card-body">
            <div className="row g-3">
              {images.map((m) => (
                <div key={m.media_id} className="col-6 col-md-4 col-xl-3">
                  <a href={m.file_path} target="_blank" rel="noreferrer" title={m.title}>
                    <img
                      src={m.file_path}
                      alt={m.title}
                      className="img-fluid rounded"
                      style={{ height: 170, width: '100%', objectFit: 'cover' }}
                    />
                  </a>
                  {m.caption && <p className="small text-muted mt-1 mb-0">{m.caption}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {videos.length > 0 && (
        <div className="card mg-card mb-4">
          <div className="card-header">
            <h5 className="mb-0">
              <i className="fa-solid fa-film me-2 text-gold" />
              Videos
            </h5>
          </div>
          <div className="card-body">
            <div className="row g-3">
              {videos.map((m) => (
                <div key={m.media_id} className="col-md-4">
                  <a href={m.file_path} target="_blank" rel="noreferrer" className="text-decoration-none">
                    <div className="bg-dark rounded d-flex align-items-center justify-content-center text-white" style={{ height: 160 }}>
                      <div className="text-center">
                        <i className="fa-solid fa-film fa-2x mb-1 d-block text-gold" />
                        <small>{m.title}</small>
                      </div>
                    </div>
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {documents.length > 0 && (
        <div className="card mg-card mb-4">
          <div className="card-header">
            <h5 className="mb-0">
              <i className="fa-solid fa-file-lines me-2 text-gold" />
              Documents &amp; Obituary
            </h5>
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
                  <a href={doc.file_path} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                    <i className="fa-solid fa-download me-1" />
                    Open
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="card mg-card mb-4">
        <div className="card-header">
          <h5 className="mb-0">
            <i className="fa-solid fa-heart me-2 text-gold" />
            Words of Comfort
            {tributes.length > 0 && <span className="badge bg-secondary ms-2">{tributes.length}</span>}
          </h5>
        </div>
        <div className="card-body">
          {tributes.length > 0 ? (
            tributes.map((t) => (
              <div key={t.tribute_id} className="mg-tribute-block mb-3">
                <blockquote className="blockquote fst-italic mb-1" style={{ whiteSpace: 'pre-line' }}>
                  &ldquo;{t.tribute_text}&rdquo;
                </blockquote>
                <footer className="blockquote-footer mb-0">
                  {t.submitted_by_name}
                  {t.submitted_by_church ? `, ${t.submitted_by_church}` : ''}
                  {t.relationship && <span className="text-muted"> ({t.relationship})</span>}
                </footer>
              </div>
            ))
          ) : (
            <p className="text-muted mb-0">No words of comfort have been shared yet. Be the first to write one.</p>
          )}
        </div>
      </div>

      <div className="card mg-card mb-4" style={{ maxWidth: 760 }}>
        <div className="card-header">
          <h5 className="mb-0">
            <i className="fa-solid fa-pen-to-square me-2 text-gold" />
            Leave a Message for the Family
          </h5>
        </div>
        <div className="card-body">
          {submitted && (
            <div className="alert alert-success" role="status">
              <i className="fa-solid fa-circle-check me-2" />
              {submitted}
            </div>
          )}
          {formError && (
            <div className="alert alert-danger py-2" role="alert">
              {formError}
            </div>
          )}
          <form onSubmit={onSubmit} noValidate>
            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Your Name <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={255}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Relationship</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={120}
                  placeholder="e.g. Friend, Fellow YPD member"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Your Church</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={255}
                  value={church}
                  onChange={(e) => setChurch(e.target.value)}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Your Conference</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={255}
                  value={conference}
                  onChange={(e) => setConference(e.target.value)}
                />
              </div>
            </div>
            <div className="mb-3">
              <label className="form-label fw-semibold">
                Your Message <span className="text-danger">*</span>
              </label>
              <textarea
                className="form-control"
                rows={4}
                maxLength={MAX_CHARS}
                placeholder="Share a short word of comfort and encouragement for the family…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
              />
              <div className="form-text text-end">
                {Array.from(text).length} / {MAX_CHARS} characters
              </div>
            </div>
            <div className="d-flex justify-content-end">
              <button type="submit" className="btn btn-mg-primary" disabled={submitTribute.isPending}>
                <i className="fa-solid fa-heart me-1" />
                {submitTribute.isPending ? 'Sending…' : 'Send Message'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
