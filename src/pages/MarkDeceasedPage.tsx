import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import MemberAvatar from '../components/MemberAvatar';
import { Loading } from '../components/Loading';
import { useToast } from '../components/Toast';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatDate } from '../lib/format';
import type { DeceasedDetails, Member } from '../lib/types';

interface FormState {
  date_of_passing: string;
  age_at_passing: string;
  place_of_passing: string;
  cause_of_passing: string;
  years_in_ypd: string;
  date_of_funeral: string;
  place_of_funeral: string;
  officiating_minister: string;
  memorial_year: string;
  included_in_service: string;
  roles_held: string;
  achievements: string;
  tribute_summary: string;
}

const str = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));

export default function MarkDeceasedPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const isSuperadmin = user?.role === 'superadmin';

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<{ member: Member; deceased: DeceasedDetails | null }>(`/members/${id}`),
    enabled: Boolean(id),
  });

  const [form, setForm] = useState<FormState>({
    date_of_passing: '',
    age_at_passing: '',
    place_of_passing: '',
    cause_of_passing: '',
    years_in_ypd: '',
    date_of_funeral: '',
    place_of_funeral: '',
    officiating_minister: '',
    memorial_year: String(new Date().getFullYear()),
    included_in_service: 'Pending',
    roles_held: '',
    achievements: '',
    tribute_summary: '',
  });
  const [hasExisting, setHasExisting] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const d = data?.deceased;
    if (d) {
      setHasExisting(true);
      setForm({
        date_of_passing: str(d.date_of_passing),
        age_at_passing: str(d.age_at_passing),
        place_of_passing: str(d.place_of_passing),
        cause_of_passing: str(d.cause_of_passing),
        years_in_ypd: str(d.years_in_ypd),
        date_of_funeral: str(d.date_of_funeral),
        place_of_funeral: str(d.place_of_funeral),
        officiating_minister: str(d.officiating_minister),
        memorial_year: str(d.memorial_year ?? new Date().getFullYear()),
        included_in_service: d.included_in_service || 'Pending',
        roles_held: str(d.roles_held),
        achievements: str(d.achievements),
        tribute_summary: str(d.tribute_summary),
      });
    }
  }, [data]);

  const set =
    (key: keyof FormState) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.date_of_passing) {
      setError('Date of Passing must be a valid date (YYYY-MM-DD).');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/members/${id}/deceased`, {
        method: 'PUT',
        body: {
          ...form,
          age_at_passing: form.age_at_passing ? Number(form.age_at_passing) : null,
          years_in_ypd: form.years_in_ypd ? Number(form.years_in_ypd) : null,
          memorial_year: form.memorial_year ? Number(form.memorial_year) : null,
          included_in_service: isSuperadmin ? form.included_in_service : 'Pending',
        },
      });
      toast.notify('success', hasExisting ? 'Deceased record updated.' : 'Deceased record saved.');
      navigate(`/admin/members/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save deceased record.');
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) return <Loading />;
  if (loadError || !data?.member) {
    return (
      <div className="alert alert-danger">
        {loadError instanceof Error ? loadError.message : 'Member not found.'}
      </div>
    );
  }
  const member = data.member;

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-cross me-2" />
          Deceased Details
        </h2>
        <Link to={`/admin/members/${id}`} className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" />
          Back to Profile
        </Link>
      </div>

      <div className="card mg-card mb-4 border-start border-4 border-gold">
        <div className="card-body d-flex align-items-center gap-3">
          <MemberAvatar photo={member.profile_photo_path} name={member.name} surname={member.surname_name} size={60} />
          <div>
            <h5 className="mb-0">
              {member.name} {member.surname_name}
            </h5>
            <small className="text-muted">
              {member.church_name || ''}
              {member.component ? ` · ${member.component}` : ''}
              {member.dob ? ` · Born ${formatDate(member.dob)}` : ''}
            </small>
          </div>
        </div>
      </div>

      <div className="card mg-card">
        <div className="card-body">
          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={onSubmit} noValidate>
            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-calendar-xmark me-2" />
              Passing Details
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-3">
                <label className="form-label fw-semibold">
                  Date of Passing <span className="text-danger">*</span>
                </label>
                <input
                  type="date"
                  className="form-control"
                  value={form.date_of_passing}
                  onChange={set('date_of_passing')}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Age at Passing</label>
                <input
                  type="number"
                  className="form-control"
                  min={0}
                  max={130}
                  value={form.age_at_passing}
                  onChange={set('age_at_passing')}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Place of Passing</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="City, Country"
                  value={form.place_of_passing}
                  onChange={set('place_of_passing')}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">
                  Cause of Passing <small className="text-muted">(optional — family consent)</small>
                </label>
                <input
                  type="text"
                  className="form-control"
                  value={form.cause_of_passing}
                  onChange={set('cause_of_passing')}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Years in YPD</label>
                <input
                  type="number"
                  className="form-control"
                  min={0}
                  max={100}
                  value={form.years_in_ypd}
                  onChange={set('years_in_ypd')}
                />
              </div>
            </div>

            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-church me-2" />
              Funeral Details
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-3">
                <label className="form-label fw-semibold">Date of Funeral</label>
                <input type="date" className="form-control" value={form.date_of_funeral} onChange={set('date_of_funeral')} />
              </div>
              <div className="col-md-5">
                <label className="form-label fw-semibold">Place of Funeral</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Church / Funeral Home name & location"
                  value={form.place_of_funeral}
                  onChange={set('place_of_funeral')}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Officiating Minister</label>
                <input
                  type="text"
                  className="form-control"
                  value={form.officiating_minister}
                  onChange={set('officiating_minister')}
                />
              </div>
            </div>

            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-dove me-2" />
              Memorial Service
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-3">
                <label className="form-label fw-semibold">Memorial Year</label>
                <input
                  type="number"
                  className="form-control"
                  min={2000}
                  max={new Date().getFullYear() + 2}
                  value={form.memorial_year}
                  onChange={set('memorial_year')}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Include in Service?</label>
                <select
                  className="form-select"
                  value={form.included_in_service}
                  onChange={set('included_in_service')}
                  disabled={!isSuperadmin}
                >
                  <option value="Pending">Pending Review</option>
                  {isSuperadmin && (
                    <>
                      <option value="Yes">Yes — Approved</option>
                      <option value="No">No — Excluded</option>
                    </>
                  )}
                </select>
                {!isSuperadmin && (
                  <div className="form-text">Only a superadmin can approve records for the service.</div>
                )}
              </div>
            </div>

            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-award me-2" />
              Service Record
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-6">
                <label className="form-label fw-semibold">Roles Held</label>
                <textarea
                  className="form-control"
                  rows={4}
                  placeholder="Leadership positions, offices held in YPD…"
                  value={form.roles_held}
                  onChange={set('roles_held')}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label fw-semibold">Achievements &amp; Contributions</label>
                <textarea
                  className="form-control"
                  rows={4}
                  placeholder="Key achievements and contributions to the YPD…"
                  value={form.achievements}
                  onChange={set('achievements')}
                />
              </div>
              <div className="col-12">
                <label className="form-label fw-semibold">
                  Official Tribute Summary <small className="text-muted">(used in the memorial booklet)</small>
                </label>
                <textarea
                  className="form-control"
                  rows={5}
                  placeholder="A brief, dignified tribute to be read at the Monique Gonzalez Memorial Service…"
                  value={form.tribute_summary}
                  onChange={set('tribute_summary')}
                />
              </div>
            </div>

            <hr className="my-4" />
            <div className="d-flex gap-2 justify-content-end">
              <Link to={`/admin/members/${id}`} className="btn btn-outline-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-mg-primary" disabled={submitting}>
                <i className="fa-solid fa-save me-1" />
                {submitting ? 'Saving…' : hasExisting ? 'Update Deceased Record' : 'Save Deceased Record'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
