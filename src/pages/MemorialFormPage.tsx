import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../components/Toast';
import { useConfirm } from '../components/ConfirmDialog';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';

interface MemorialFormData {
  name: string;
  surname_name: string;
  preferred_name: string;
  church_name: string;
  area_name: string;
  component: string;
  joined_ypd: 'Yes' | 'No' | null;
  full_member_of_church: 'Yes' | 'No' | null;
  dob: string;
  date_of_passing: string;
  place_of_passing: string;
  cause_of_passing: string;
  date_of_funeral: string;
  place_of_funeral: string;
  officiating_minister: string;
  age_at_passing: string;
  years_in_ypd: string;
  roles_held: string;
  achievements: string;
  tribute_summary: string;
  memorial_year: string;
  included_in_service: 'Yes' | 'No' | 'Pending';
}

const INITIAL: MemorialFormData = {
  name: '',
  surname_name: '',
  preferred_name: '',
  church_name: '',
  area_name: '',
  component: '',
  joined_ypd: null,
  full_member_of_church: null,
  dob: '',
  date_of_passing: '',
  place_of_passing: '',
  cause_of_passing: '',
  date_of_funeral: '',
  place_of_funeral: '',
  officiating_minister: '',
  age_at_passing: '',
  years_in_ypd: '',
  roles_held: '',
  achievements: '',
  tribute_summary: '',
  memorial_year: String(new Date().getFullYear()),
  included_in_service: 'Pending',
};

export default function MemorialFormPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [form, setForm] = useState<MemorialFormData>(INITIAL);
  const [submitting, setSubmitting] = useState(false);

  const update = (field: keyof MemorialFormData, value: string | 'Yes' | 'No' | 'Pending' | null) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const submit = useMutation({
    mutationFn: async () => {
      setSubmitting(true);
      try {
        const memberBody: Record<string, unknown> = {
          name: form.name,
          surname_name: form.surname_name,
          preferred_name: form.preferred_name || null,
          church_name: form.church_name || null,
          area_name: form.area_name || null,
          component: form.component || null,
          joined_ypd: form.joined_ypd,
          full_member_of_church: form.full_member_of_church,
          dob: form.dob || null,
          current_status: 'Deceased',
        };

        const member = await apiFetch<{ member_id: number; current_status: string; has_deceased: boolean }>(`/members`, {
          method: 'POST',
          body: memberBody,
        });

        const deceasedBody: Record<string, unknown> = {
          date_of_passing: form.date_of_passing,
          place_of_passing: form.place_of_passing || null,
          cause_of_passing: form.cause_of_passing || null,
          date_of_funeral: form.date_of_funeral || null,
          place_of_funeral: form.place_of_funeral || null,
          officiating_minister: form.officiating_minister || null,
          age_at_passing: form.age_at_passing ? Number(form.age_at_passing) : null,
          years_in_ypd: form.years_in_ypd ? Number(form.years_in_ypd) : null,
          roles_held: form.roles_held || null,
          achievements: form.achievements || null,
          tribute_summary: form.tribute_summary || null,
          memorial_year: form.memorial_year ? Number(form.memorial_year) : null,
          included_in_service: form.included_in_service,
        };

        await apiFetch(`/members/${member.member_id}/deceased`, {
          method: 'PUT',
          body: deceasedBody,
        });

        return member.member_id;
      } finally {
        setSubmitting(false);
      }
    },
    onSuccess: (memberId) => {
      toast.notify('success', 'Memorial entry created.');
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['deceased'] });
      navigate(`/admin/members/${memberId}`);
    },
    onError: (err) => {
      toast.notify('error', err instanceof Error ? err.message : 'Memorial entry failed.');
    },
  });

  function onConfirm() {
    confirm({
      title: 'Create memorial entry',
      message: 'This will create a new deceased member record.',
      confirmLabel: 'Create',
      danger: true,
    }).then(() => submit.mutate());
  }

  return (
    <div className="memorial-form">
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb small mb-0">
          <li className="breadcrumb-item">
            <Link to="/admin/deceased">Deceased</Link>
          </li>
          <li className="breadcrumb-item active">New Memorial Entry</li>
        </ol>
      </nav>

      <div className="row">
        <div className="col-lg-8">
          <div className="card mg-card mb-4">
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">
                <i className="fa-solid fa-cross me-2 text-gold" />
                New Memorial Entry
              </h5>
              <button type="button" className="btn btn-success btn-sm" disabled={submitting} onClick={onConfirm}>
                <i className="fa-solid fa-floppy-disk me-1" />
                Save
              </button>
            </div>
            <div className="card-body">
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label fw-medium">First name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    placeholder="First name"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-medium">Surname</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.surname_name}
                    onChange={(e) => update('surname_name', e.target.value)}
                    placeholder="Surname"
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Preferred name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.preferred_name}
                    onChange={(e) => update('preferred_name', e.target.value)}
                    placeholder="If different"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Church</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.church_name}
                    onChange={(e) => update('church_name', e.target.value)}
                    placeholder="Church name"
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Area</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.area_name}
                    onChange={(e) => update('area_name', e.target.value)}
                    placeholder="Area name"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Component</label>
                  <select
                    className="form-select"
                    value={form.component}
                    onChange={(e) => update('component', e.target.value)}
                  >
                    <option value="">Select…</option>
                    <option value="MB">Mite Box</option>
                    <option value="AS">Amos Society</option>
                    <option value="Y">Youth</option>
                    <option value="YA">Young Adults</option>
                  </select>
                </div>

                <div className="col-md-6">
                  <label className="form-label">Joined YPD</label>
                  <select
                    className="form-select"
                    value={form.joined_ypd ?? ''}
                    onChange={(e) => update('joined_ypd', e.target.value as 'Yes' | 'No' | null)}
                  >
                    <option value="">Select…</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Full church member</label>
                  <select
                    className="form-select"
                    value={form.full_member_of_church ?? ''}
                    onChange={(e) => update('full_member_of_church', e.target.value as 'Yes' | 'No' | null)}
                  >
                    <option value="">Select…</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>

                <div className="col-md-6">
                  <label className="form-label">Date of birth</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.dob}
                    onChange={(e) => update('dob', e.target.value)}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label fw-medium">Date of passing</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.date_of_passing}
                    onChange={(e) => update('date_of_passing', e.target.value)}
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Place of passing</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.place_of_passing}
                    onChange={(e) => update('place_of_passing', e.target.value)}
                    placeholder="City or location"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Cause of passing</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.cause_of_passing}
                    onChange={(e) => update('cause_of_passing', e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Date of funeral</label>
                  <input
                    type="date"
                    className="form-control"
                    value={form.date_of_funeral}
                    onChange={(e) => update('date_of_funeral', e.target.value)}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Place of funeral</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.place_of_funeral}
                    onChange={(e) => update('place_of_funeral', e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Officiating minister</label>
                  <input
                    type="text"
                    className="form-control"
                    value={form.officiating_minister}
                    onChange={(e) => update('officiating_minister', e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Age at passing</label>
                  <input
                    type="number"
                    className="form-control"
                    value={form.age_at_passing}
                    onChange={(e) => update('age_at_passing', e.target.value)}
                    min="0"
                    placeholder="Optional"
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label">Years in YPD</label>
                  <input
                    type="number"
                    className="form-control"
                    value={form.years_in_ypd}
                    onChange={(e) => update('years_in_ypd', e.target.value)}
                    min="0"
                    placeholder="Optional"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Memorial year</label>
                  <input
                    type="number"
                    className="form-control"
                    value={form.memorial_year}
                    onChange={(e) => update('memorial_year', e.target.value)}
                    min="1900"
                    max="2100"
                    required
                  />
                </div>

                <div className="col-md-6">
                  <label className="form-label fw-medium">Included in service</label>
                  <select
                    className="form-select"
                    value={form.included_in_service}
                    onChange={(e) => update('included_in_service', e.target.value as 'Yes' | 'No' | 'Pending')}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Roles held</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={form.roles_held}
                    onChange={(e) => update('roles_held', e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                <div className="col-12">
                  <label className="form-label">Achievements</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={form.achievements}
                    onChange={(e) => update('achievements', e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                <div className="col-12">
                  <label className="form-label">Official tribute</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    value={form.tribute_summary}
                    onChange={(e) => update('tribute_summary', e.target.value)}
                    placeholder="Brief tribute summary"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}