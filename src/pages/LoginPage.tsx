import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/admin';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      navigate(user.must_change_password ? '/change-password' : from, { replace: true });
    }
  }, [loading, user, navigate, from]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Please enter your username and password.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const signedIn = await login(username.trim(), password);
      navigate(signedIn.must_change_password ? '/change-password' : from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mg-login-body d-flex align-items-center justify-content-center min-vh-100 px-3">
      <div className="mg-login-card card shadow-lg" style={{ width: '100%', maxWidth: 420 }}>
        <div className="card-body p-5">
          <div className="text-center mb-4">
            <div className="mg-login-icon mb-3">
              <i className="fa-solid fa-dove fa-3x" />
            </div>
            <h1 className="h4 fw-bold">MG Memorial System</h1>
            <p className="text-muted small mb-0">19th Episcopal District — YPD</p>
          </div>

          {error && (
            <div className="alert alert-danger d-flex align-items-center gap-2 py-2" role="alert">
              <i className="fa-solid fa-circle-exclamation" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={onSubmit} noValidate>
            <div className="mb-3">
              <label htmlFor="username" className="form-label fw-semibold">
                Username
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <i className="fa-solid fa-user fa-sm" />
                </span>
                <input
                  type="text"
                  id="username"
                  className="form-control"
                  autoComplete="username"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="password" className="form-label fw-semibold">
                Password
              </label>
              <div className="input-group">
                <span className="input-group-text">
                  <i className="fa-solid fa-lock fa-sm" />
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  className="form-control"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  className="btn btn-outline-secondary"
                  type="button"
                  aria-label="Show/hide password"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  <i className={`fa-solid fa-sm ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-mg-primary w-100" disabled={submitting}>
              <i className="fa-solid fa-right-to-bracket me-2" />
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>
          </form>

          <div className="text-center mt-4">
            <a href="/" className="small text-muted">
              <i className="fa-solid fa-arrow-left me-1" />
              Back to the memorial site
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
