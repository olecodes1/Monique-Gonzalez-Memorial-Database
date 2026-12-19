import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { ProtectedRoute } from './components/Loading';
import type { Role } from './lib/types';
import LoginPage from './pages/LoginPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import DashboardPage from './pages/DashboardPage';
import MembersPage from './pages/MembersPage';
import MemberFormPage from './pages/MemberFormPage';
import DeceasedPage from './pages/DeceasedPage';
import MarkDeceasedPage from './pages/MarkDeceasedPage';
import MemberProfilePage from './pages/MemberProfilePage';
import MediaGalleryPage from './pages/MediaGalleryPage';
import AddMediaPage from './pages/AddMediaPage';
import AddDocumentPage from './pages/AddDocumentPage';
import TributesPage from './pages/TributesPage';
import AddTributePage from './pages/AddTributePage';
import ReportsPage from './pages/ReportsPage';
import ExportBookletPage from './pages/ExportBookletPage';
import RecycleBinPage from './pages/RecycleBinPage';
import SearchPage from './pages/SearchPage';
import ErrorPage from './pages/ErrorPage';
import PublicRotatorPage from './pages/PublicRotatorPage';
import MemorialFormPage from './pages/MemorialFormPage';
import AdminUsersPage from './pages/AdminUsersPage';

const STAFF: Role[] = ['superadmin', 'conference_admin'];
const SUPERADMIN: Role[] = ['superadmin'];

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[MG] UI error:', error, info);
  }

  render() {
    if (this.state.hasError) return <ErrorPage />;
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        {/* Public: condolence rotator */}
        <Route
          path="/in-memoriam"
          element={<PublicRotatorPage />}
        />

        {/* Printable booklet: no navbar/footer */}
        <Route
          path="/reports/export"
          element={
            <ProtectedRoute>
              <ExportBookletPage />
            </ProtectedRoute>
          }
        />

        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route path="/" element={<DashboardPage />} />
          <Route path="/members" element={<MembersPage />} />
          <Route
            path="/members/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <MemberFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id/edit"
            element={
              <ProtectedRoute roles={STAFF}>
                <MemberFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id/deceased"
            element={
              <ProtectedRoute roles={STAFF}>
                <MarkDeceasedPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/memorial/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <MemorialFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id"
            element={<MemberProfilePage />}
          />
          <Route
            path="/members/:id/media/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <AddMediaPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/members/:id/documents/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <AddDocumentPage />
              </ProtectedRoute>
            }
          />
          <Route path="/members/:id/tributes/new" element={<AddTributePage />} />
          <Route path="/deceased" element={<DeceasedPage />} />
          <Route path="/gallery" element={<MediaGalleryPage />} />
          <Route path="/tributes" element={<TributesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route
            path="/recycle-bin"
            element={
              <ProtectedRoute roles={SUPERADMIN}>
                <RecycleBinPage />
              </ProtectedRoute>
            }
          />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/error" element={<ErrorPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>

        {/* Admin-only user management */}
        <Route
          element={
            <ProtectedRoute roles={SUPERADMIN}>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/admin/users" element={<AdminUsersPage />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
