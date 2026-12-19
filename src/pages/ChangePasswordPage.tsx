import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function ChangePasswordPage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const forced = Boolean(user?.must_change_password);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!forced && !currentPassword) {
      setError('Current password is incorrect.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/password', {
        method: 'POST',
        body: {
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        },
      });
      toast.notify('success', 'Password changed successfully.');
      await refresh();
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mg-page-title">
          <i className="fa-solid fa-key me-2" />
          Change Password
        </h2>
        {!forced && (
          <Link to="/" className="btn btn-sm btn-outline-secondary">
            <i className="fa-solid fa-arrow-left me-1" />
            Back
          </Link>
        )}
      </div>

      {forced && (
        <div className="alert alert-warning d-flex gap-2 mb-4">
          <i className="fa-solid fa-lock mt-1" />
          <span>You must change your password before continuing. This is required on first login.</span>
        </div>
      )}

      <div className="card mg-card" style={{ maxWidth: 480 }}>
        <div className="card-body">
          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={onSubmit} noValidate>
            {!forced && (
              <div className="mb-3">
                <label className="form-label fw-semibold">
                  Current Password <span className="text-danger">*</span>
                </label>
                <input
                  type="password"
                  className="form-control"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="mb-3">
              <label className="form-label fw-semibold">
                New Password <span className="text-danger">*</span>
              </label>
              <input
                type="password"
                className="form-control"
                autoComplete="new-password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <div className="form-text">Minimum 8 characters.</div>
            </div>

            <div className="mb-4">
              <label className="form-label fw-semibold">
                Confirm New Password <span className="text-danger">*</span>
              </label>
              <input
                type="password"
                className="form-control"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn btn-mg-primary w-100" disabled={submitting}>
              <i className="fa-solid fa-save me-1" />
              {submitting ? 'Saving…' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
