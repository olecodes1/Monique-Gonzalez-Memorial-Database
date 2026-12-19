import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../../src/App';
import { AuthProvider } from '../../src/lib/auth';
import { ToastProvider } from '../../src/components/Toast';
import { ConfirmProvider } from '../../src/components/ConfirmDialog';
import { jsonResponse } from '../helpers/http';

function renderApp(initialPath = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <ToastProvider>
            <ConfirmProvider>
              <App />
            </ConfirmProvider>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

type Handler = (init?: RequestInit) => Response;

function mockApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const pathname = url.split('?')[0];
    for (const [path, handler] of Object.entries(handlers)) {
      if (pathname.endsWith(path)) return handler(init);
    }
    return jsonResponse({ error: 'Not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const unauthorised: Handler = () => jsonResponse({ error: 'Please sign in.' }, 401);

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('login flow', () => {
  it('shows the login form when there is no session', async () => {
    mockApi({ '/api/auth/me': unauthorised });
    renderApp('/login');
    expect(await screen.findByRole('heading', { name: 'MG Memorial System' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('asks for username and password before sending a request', async () => {
    const user = userEvent.setup();
    mockApi({ '/api/auth/me': unauthorised });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'MG Memorial System' });

    await user.click(screen.getByRole('button', { name: /Sign In/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter your username and password.');
  });

  it('shows the server error for wrong credentials', async () => {
    const user = userEvent.setup();
    mockApi({
      '/api/auth/me': unauthorised,
      '/api/auth/login': () => jsonResponse({ error: 'Invalid username or password. Please try again.' }, 401),
    });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'MG Memorial System' });

    await user.type(screen.getByLabelText('Username'), 'superadmin');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: /Sign In/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid username or password.');
  });

  it('redirects to change password on first login', async () => {
    const user = userEvent.setup();
    mockApi({
      '/api/auth/me': unauthorised,
      '/api/auth/login': () =>
        jsonResponse({
          data: {
            user: {
              user_id: 1,
              username: 'superadmin',
              role: 'superadmin',
              full_name: 'System Administrator',
              email: 'admin@19edypd.org',
              conference_id: null,
              must_change_password: true,
            },
          },
        }),
    });
    renderApp('/login');
    await screen.findByRole('heading', { name: 'MG Memorial System' });

    await user.type(screen.getByLabelText('Username'), 'superadmin');
    await user.type(screen.getByLabelText('Password'), 'Admin@2026');
    await user.click(screen.getByRole('button', { name: /Sign In/ }));

    expect(await screen.findByRole('heading', { name: /Change Password/ })).toBeInTheDocument();
    expect(screen.getByText(/You must change your password before continuing/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Current Password/)).not.toBeInTheDocument();
  });
});

describe('authenticated shell', () => {
  it('renders the dashboard for a viewer without staff actions', async () => {
    mockApi({
      '/api/auth/me': () =>
        jsonResponse({
          data: {
            user: {
              user_id: 3,
              username: 'viewer',
              role: 'viewer',
              full_name: 'Read Only',
              email: null,
              conference_id: null,
              must_change_password: false,
            },
          },
        }),
      '/api/dashboard': () =>
        jsonResponse({
          data: {
            stats: { totalDeceased: 3, pendingApproval: 1, pendingTributes: 2 },
            recentDeceased: [],
          },
        }),
    });
    renderApp('/admin');

    expect(await screen.findByText('Deceased Members')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Recent Deceased Members')).toBeInTheDocument();
    expect(screen.queryByText('Total Members')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Add Deceased Member/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Members/ })).not.toBeInTheDocument();
  });

  it('shows the deceased list with rows and an add button for staff', async () => {
    mockApi({
      '/api/auth/me': () =>
        jsonResponse({
          data: {
            user: {
              user_id: 1,
              username: 'superadmin',
              role: 'superadmin',
              full_name: 'System Administrator',
              email: null,
              conference_id: null,
              must_change_password: false,
            },
          },
        }),
      '/api/conferences': () => jsonResponse({ data: [] }),
      '/api/deceased': () =>
        jsonResponse({
          data: {
            deceased: [
              {
                member_id: 5,
                name: 'Grace',
                surname_name: 'Nkosi',
                preferred_name: null,
                church_name: 'Ebenezer',
                conference_name: 'Gauteng Annual Conference',
                component: 'YA',
                date_of_passing: '2026-01-05',
                memorial_year: 2026,
                included_in_service: 'Yes',
                tribute_summary: 'A faithful servant.',
                profile_photo_path: null,
              },
            ],
            years: [2026],
            meta: { total: 1, page: 1, per_page: 24, total_pages: 1, has_prev: false, has_next: false },
          },
        }),
    });
    renderApp('/admin/deceased');

    expect(await screen.findByText(/Nkosi, Grace/)).toBeInTheDocument();
    expect(screen.getByText('1 record found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add Deceased Member/ })).toBeInTheDocument();
  });
});
