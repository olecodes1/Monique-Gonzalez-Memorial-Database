import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import { Loading } from '../components/Loading';
import { useToast } from '../components/Toast';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Member } from '../lib/types';

const MAX_CHARS = 3000;

export default function AddTributePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const isSuperadmin = user?.role === 'superadmin';

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<{ member: Member }>(`/members/${id}`),
    enabled: Boolean(id),
  });

  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [church, setChurch] = useState('');
  const [conference, setConference] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Your name is required.');
      return;
    }
    if (!text.trim()) {
      setError('Tribute text is required.');
      return;
    }
    if (Array.from(text).length > MAX_CHARS) {
      setError(`Tribute text must not exceed ${MAX_CHARS} characters.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; is_approved: boolean }>('/tributes', {
        method: 'POST',
        body: {
          member_id: Number(id),
          submitted_by_name: name.trim(),
          relationship: relationship || null,
          submitted_by_church: church || null,
          submitted_by_conference: conference || null,
          tribute_text: text.trim(),
        },
      });
      toast.notify('success', res.message);
      navigate(`/admin/members/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit tribute.');
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) return <Loading />;
  if (loadError || !data?.member) {
    return <div className="alert alert-danger">{loadError instanceof Error ? loadError.message : 'Member not found.'}</div>;
  }
  const member = data.member;

  if (member.current_status !== 'Deceased') {
    return (
      <div className="alert alert-warning">
        Deceased member not found. Only deceased members can receive tributes.{' '}
        <Link to="/admin/deceased">Back to Deceased Members</Link>
      </div>
    );
  }

  const count = Array.from(text).length;

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-heart me-2" />
          Add Tribute
        </h2>
        <Link to={`/admin/members/${id}`} className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" />
          Back to Profile
        </Link>
      </div>

      <div className="card mg-card mb-4 border-start border-4 border-gold">
        <div className="card-body d-flex align-items-center gap-3 py-3">
          <MemberAvatar photo={member.profile_photo_path} name={member.name} surname={member.surname_name} size={50} />
          <div>
            <strong>
              {member.name} {member.surname_name}
            </strong>
            <div className="small text-muted">In loving memory</div>
          </div>
        </div>
      </div>

      <div className="card mg-card" style={{ maxWidth: 680 }}>
        <div className="card-body">
          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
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
                <label className="form-label fw-semibold">Your Relationship</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={120}
                  placeholder="e.g. Fellow YPDer, Friend, Mentor…"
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

            <div className="mb-4">
              <label className="form-label fw-semibold">
                Your Tribute <span className="text-danger">*</span>
              </label>
              <textarea
                className="form-control"
                rows={7}
                maxLength={MAX_CHARS}
                placeholder="Share a memory, a word of tribute, or a reflection on the life of this beloved YPD member…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
              />
              <div className="form-text text-end">
                <span>{count}</span> / {MAX_CHARS} characters
              </div>
            </div>

            {!isSuperadmin && (
              <div className="alert alert-info d-flex gap-2 py-2 small">
                <i className="fa-solid fa-circle-info mt-1" />
                <span>Tributes are reviewed before being displayed on the memorial profile.</span>
              </div>
            )}

            <div className="d-flex gap-2 justify-content-end">
              <Link to={`/admin/members/${id}`} className="btn btn-outline-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-mg-primary" disabled={submitting}>
                <i className="fa-solid fa-heart me-1" />
                {submitting ? 'Submitting…' : 'Submit Tribute'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
