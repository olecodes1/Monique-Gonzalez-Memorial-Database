import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiFetch, qs } from '../lib/api';
import { useToast } from '../components/Toast';
import { useConfirm } from '../components/ConfirmDialog';
import { roleLabel } from '../lib/format';
import type { User } from '../lib/types';

interface UsersResponse {
  users: User[];
  meta?: {
    total: number;
    page: number;
    per_page: number;
    total_pages: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

interface UserWithCreatedAt extends User {
  created_at?: string;
}

export default function AdminUsersPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const usersQuery = useQuery({
    queryKey: ['users', page, search],
    queryFn: () =>
      apiFetch<UsersResponse>(`/users${qs({ page, search })}`),
  });

  const data = usersQuery.data as UsersResponse | undefined;
  const users = data?.users ?? [];
  const meta = data?.meta ?? undefined;
  const loading = usersQuery.isLoading;
  const hasNext = meta && meta.has_next;
  const hasPrev = meta && meta.has_prev;

  const createUser = useMutation({
    mutationFn: async (body: {
      username: string;
      password: string;
      role: 'superadmin' | 'conference_admin' | 'viewer';
      full_name?: string | null;
      email?: string | null;
    }) => {
      await apiFetch(`/users`, {
        method: 'POST',
        body: { ...body, conference_id: null },
      });
    },
    onSuccess: () => {
      toast.notify('success', 'User created. They must change their password on first sign in.');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => {
      toast.notify('error', err instanceof Error ? err.message : 'User creation failed.');
    },
  });

  return (
    <div className="admin-users">
      <nav aria-label="breadcrumb" className="mb-3">
        <ol className="breadcrumb small mb-0">
          <li className="breadcrumb-item">
            <Link to="/admin">Dashboard</Link>
          </li>
          <li className="breadcrumb-item active">Admin Users</li>
        </ol>
      </nav>

      <div className="row g-3 mb-4 align-items-start">
        <div className="col-lg-4">
          <div className="card mg-card">
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">
                <i className="fa-solid fa-users-gear me-2 text-gold" />
                New Admin User
              </h5>
            </div>
            <div className="card-body">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const formData = new FormData(form);
                  const username = String(formData.get('username') ?? '').trim();
                  const password = String(formData.get('password') ?? '').trim();
                  const role = String(formData.get('role') ?? '');
                  const fullName = String(formData.get('full_name') ?? '').trim() || null;
                  const email = String(formData.get('email') ?? '').trim() || null;

                  if (!username || !password || !role) {
                    toast.notify('error', 'Please complete the form.');
                    return;
                  }

                  createUser.mutate({
                    username,
                    password,
                    role: role as 'superadmin' | 'conference_admin' | 'viewer',
                    full_name: fullName,
                    email,
                  });
                  form.reset();
                }}
              >
                <div className="mb-3">
                  <label className="form-label fw-medium">Username</label>
                  <input
                    type="text"
                    className="form-control"
                    name="username"
                    required
                    autoComplete="username"
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-medium">Password</label>
                  <input
                    type="password"
                    className="form-control"
                    name="password"
                    minLength={8}
                    required
                    autoComplete="new-password"
                  />
                  <div className="form-text">At least 8 characters.</div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-medium">Role</label>
                  <select className="form-select" name="role" required>
                    <option value="">Select…</option>
                    <option value="superadmin">Superadmin</option>
                    <option value="conference_admin">Conference admin</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label">Full name</label>
                  <input
                    type="text"
                    className="form-control"
                    name="full_name"
                    autoComplete="name"
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-control"
                    name="email"
                    autoComplete="email"
                  />
                </div>
                <div className="d-grid">
                  <button
                    type="submit"
                    className="btn btn-success"
                    disabled={createUser.isPending}
                  >
                    <i className="fa-solid fa-user-plus me-1" />
                    Create User
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="card mg-card">
            <div className="card-header d-flex justify-content-between align-items-center">
              <h5 className="mb-0">
                <i className="fa-solid fa-users me-2 text-gold" />
                Admin Users
              </h5>
            </div>
            <div className="card-body p-0">
              {loading ? (
                <div className="d-flex justify-content-center align-items-center py-4 text-muted">
                  <div className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                  Loading…
                </div>
              ) : users.length > 0 ? (
                <table className="table table-sm table-borderless mb-0">
                  <thead className="small text-muted bg-light">
                    <tr>
                      <th className="ps-3 py-2">User</th>
                      <th className="py-2">Role</th>
                      <th className="py-2">Email</th>
                      <th className="py-2 text-end pe-3">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u: UserWithCreatedAt) => (
                      <tr key={u.user_id}>
                        <td className="ps-3 align-middle">
                          <div>
                            <div className="fw-semibold">{u.username}</div>
                            {u.full_name && <div className="small text-muted">{u.full_name}</div>}
                          </div>
                        </td>
                        <td className="align-middle">{roleLabel(u.role)}</td>
                        <td className="align-middle">{u.email || '—'}</td>
                        <td className="text-end align-middle pe-3 small">
                          {u.created_at ? new Date(u.created_at).toLocaleDateString('en-GB') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="d-flex justify-content-center align-items-center py-4 text-muted">
                  <div className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                  No users found.
                </div>
              )}
            </div>
            {meta && (hasNext || hasPrev) && (
              <div className="card-footer d-flex justify-content-between align-items-center flex-wrap gap-2 small">
                <div className="text-muted">Page {meta.page} of {meta.total_pages}</div>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!hasPrev}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                    }}
                  >
                    <i className="fa-solid fa-chevron-left me-1" />
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!hasNext}
                    onClick={() => {
                      setPage((p) => p + 1);
                    }}
                  >
                    Next
                    <i className="fa-solid fa-chevron-right ms-1" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}