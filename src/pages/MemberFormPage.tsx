import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '../components/Toast';
import { Loading } from '../components/Loading';
import { apiFetch, uploadToBlob, validateFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Conference, DeceasedDetails, Member } from '../lib/types';

interface FormState {
  name: string;
  surname_name: string;
  preferred_name: string;
  gender: string;
  dob: string;
  contact: string;
  email: string;
  conference_id: string;
  church_name: string;
  area_name: string;
  member_no: string;
  component: string;
  joined_ypd: string;
  full_member_of_church: string;
  current_status: string;
  robbed: string;
  year_robbed: string;
  notes: string;
}

const EMPTY: FormState = {
  name: '',
  surname_name: '',
  preferred_name: '',
  gender: '',
  dob: '',
  contact: '',
  email: '',
  conference_id: '',
  church_name: '',
  area_name: '',
  member_no: '',
  component: '',
  joined_ypd: '',
  full_member_of_church: '',
  current_status: 'Active',
  robbed: 'No',
  year_robbed: '',
  notes: '',
};

interface MemberDetailResponse {
  member: Member;
  deceased: DeceasedDetails | null;
}

export default function MemberFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const isConfAdmin = user?.role === 'conference_admin';

  const [form, setForm] = useState<FormState>(EMPTY);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [currentPhoto, setCurrentPhoto] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: conferences = [] } = useQuery({
    queryKey: ['conferences'],
    queryFn: () => apiFetch<Conference[]>('/conferences'),
  });

  const { data: existing, isLoading } = useQuery({
    queryKey: ['member', id],
    queryFn: () => apiFetch<MemberDetailResponse>(`/members/${id}`),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!isEdit && isConfAdmin && user?.conference_id) {
      setForm((f) => ({ ...f, conference_id: String(user.conference_id) }));
    }
  }, [isEdit, isConfAdmin, user?.conference_id]);

  useEffect(() => {
    if (existing?.member) {
      const m = existing.member;
      setForm({
        name: m.name || '',
        surname_name: m.surname_name || '',
        preferred_name: m.preferred_name || '',
        gender: m.gender || '',
        dob: m.dob || '',
        contact: m.contact || '',
        email: m.email || '',
        conference_id: m.conference_id ? String(m.conference_id) : '',
        church_name: m.church_name || '',
        area_name: m.area_name || '',
        member_no: m.member_no || '',
        component: m.component || '',
        joined_ypd: m.joined_ypd || '',
        full_member_of_church: m.full_member_of_church || '',
        current_status: m.current_status || 'Active',
        robbed: m.robbed || 'No',
        year_robbed: m.year_robbed ? String(m.year_robbed) : '',
        notes: m.notes || '',
      });
      setCurrentPhoto(m.profile_photo_path || null);
    }
  }, [existing]);

  const set =
    (key: keyof FormState) =>
    (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  function onPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setPhotoFile(null);
      return;
    }
    const problem = validateFile(file, 'profile');
    if (problem) {
      setError(problem);
      setPhotoFile(null);
      e.target.value = '';
      return;
    }
    setError('');
    setPhotoFile(file);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('First name is required.');
      return;
    }
    if (!form.surname_name.trim()) {
      setError('Surname is required.');
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        ...form,
        conference_id: form.conference_id ? Number(form.conference_id) : null,
        year_robbed: form.year_robbed ? Number(form.year_robbed) : null,
      };
      if (photoFile) {
        const uploaded = await uploadToBlob(photoFile, 'profile', 'profile_photos');
        payload.profile_photo_path = uploaded.url;
      }

      if (isEdit) {
        const res = await apiFetch<{ member_id: number; current_status: string; has_deceased: boolean }>(
          `/members/${id}`,
          { method: 'PATCH', body: payload },
        );
        toast.notify('success', 'Member updated successfully.');
        if (res.current_status === 'Deceased' && !res.has_deceased) {
          toast.notify('info', 'Please complete the deceased details.');
          navigate(`/members/${id}/deceased`);
        } else {
          navigate('/members');
        }
      } else {
        const res = await apiFetch<{ member_id: number; current_status: string }>('/members', {
          method: 'POST',
          body: payload,
        });
        if (res.current_status === 'Deceased') {
          toast.notify('success', 'Member added. Please complete the deceased details below.');
          navigate(`/members/${res.member_id}/deceased`);
        } else {
          toast.notify('success', `Member ${form.name} ${form.surname_name} added successfully.`);
          navigate('/members');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save member.');
    } finally {
      setSubmitting(false);
    }
  }

  if (isEdit && isLoading) return <Loading />;

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className={`fa-solid ${isEdit ? 'fa-user-pen' : 'fa-user-plus'} me-2`} />
          {isEdit ? 'Edit Member' : 'Add Member'}
        </h2>
        <Link to="/members" className="btn btn-sm btn-outline-secondary">
          <i className="fa-solid fa-arrow-left me-1" />
          {isEdit ? 'Back' : 'Back to Members'}
        </Link>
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
              <i className="fa-solid fa-id-card me-2" />
              Personal Details
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <label className="form-label fw-semibold">
                  First Name <span className="text-danger">*</span>
                </label>
                <input type="text" className="form-control" maxLength={120} value={form.name} onChange={set('name')} required />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">
                  Surname <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={120}
                  value={form.surname_name}
                  onChange={set('surname_name')}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Preferred Name</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={120}
                  placeholder="Nickname / known as"
                  value={form.preferred_name}
                  onChange={set('preferred_name')}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Gender</label>
                <select className="form-select" value={form.gender} onChange={set('gender')}>
                  <option value="">— Select —</option>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Date of Birth</label>
                <input type="date" className="form-control" value={form.dob} onChange={set('dob')} />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Contact Number</label>
                <input type="tel" className="form-control" maxLength={30} value={form.contact} onChange={set('contact')} />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Email</label>
                <input type="email" className="form-control" maxLength={255} value={form.email} onChange={set('email')} />
              </div>
            </div>

            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-church me-2" />
              Church &amp; Conference
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <label className="form-label fw-semibold">Conference</label>
                <select
                  className="form-select"
                  value={isConfAdmin ? String(user?.conference_id || '') : form.conference_id}
                  onChange={set('conference_id')}
                  disabled={isConfAdmin}
                >
                  <option value="">— Select Conference —</option>
                  {conferences.map((c) => (
                    <option key={c.conference_id} value={c.conference_id}>
                      {c.conference_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Church Name</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={255}
                  value={form.church_name}
                  onChange={set('church_name')}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label fw-semibold">Area / Circuit</label>
                <input type="text" className="form-control" maxLength={255} value={form.area_name} onChange={set('area_name')} />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Member No.</label>
                <input
                  type="text"
                  className="form-control"
                  maxLength={30}
                  placeholder="From AdminDash"
                  value={form.member_no}
                  onChange={set('member_no')}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">YPD Component</label>
                <select className="form-select" value={form.component} onChange={set('component')}>
                  <option value="">— Select —</option>
                  <option value="MB">Mite Box (MB)</option>
                  <option value="AS">Amos Society (AS)</option>
                  <option value="Y">Youth (Y)</option>
                  <option value="YA">Young Adults (YA)</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Joined YPD?</label>
                <select className="form-select" value={form.joined_ypd} onChange={set('joined_ypd')}>
                  <option value="">— Select —</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Full Church Member?</label>
                <select
                  className="form-select"
                  value={form.full_member_of_church}
                  onChange={set('full_member_of_church')}
                >
                  <option value="">— Select —</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                </select>
              </div>
            </div>

            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-circle-info me-2" />
              Status
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-3">
                <label className="form-label fw-semibold">Current Status</label>
                <select className="form-select" value={form.current_status} onChange={set('current_status')}>
                  {['Active', 'Inactive', 'Deceased', 'Unknown'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label fw-semibold">Robbed?</label>
                <select className="form-select" value={form.robbed} onChange={set('robbed')}>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </div>
              {form.robbed === 'Yes' && (
                <div className="col-md-3">
                  <label className="form-label fw-semibold">Year Robbed</label>
                  <input
                    type="number"
                    className="form-control"
                    min={1900}
                    max={new Date().getFullYear()}
                    value={form.year_robbed}
                    onChange={set('year_robbed')}
                  />
                </div>
              )}
              <div className="col-md-12">
                <label className="form-label fw-semibold">Notes</label>
                <textarea className="form-control" rows={3} maxLength={2000} value={form.notes} onChange={set('notes')} />
              </div>
            </div>

            <h5 className="mg-section-title mb-3">
              <i className="fa-solid fa-camera me-2" />
              Profile Photo
            </h5>
            <div className="row g-3 mb-4">
              <div className="col-md-6">
                {isEdit && currentPhoto && (
                  <div className="mb-2">
                    <label className="form-label fw-semibold">Current Photo</label>
                    <br />
                    <img src={currentPhoto} alt="Profile photo" className="img-thumbnail" style={{ maxHeight: 120 }} />
                  </div>
                )}
                <label className="form-label fw-semibold">{isEdit ? 'Replace Profile Photo' : 'Upload Photo'}</label>
                <input
                  type="file"
                  className="form-control"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={onPhotoChange}
                />
                <div className="form-text">
                  {isEdit ? 'Leave blank to keep current photo. ' : ''}JPG, PNG or WEBP · Max 5 MB
                </div>
              </div>
            </div>

            <hr className="my-4" />
            <div className="d-flex gap-2 justify-content-end">
              <Link to="/members" className="btn btn-outline-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-mg-primary" disabled={submitting}>
                <i className="fa-solid fa-save me-1" />
                {submitting ? 'Saving…' : isEdit ? 'Update Member' : 'Save Member'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
