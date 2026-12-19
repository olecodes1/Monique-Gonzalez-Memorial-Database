import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import PublicLayout from './components/PublicLayout';
import { ProtectedRoute } from './components/Loading';
import type { Role } from './lib/types';
import LoginPage from './pages/LoginPage';
import ChangePasswordPage from './pages/ChangePasswordPage';
import DashboardPage from './pages/DashboardPage';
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
import PublicHomePage from './pages/PublicHomePage';
import PublicAboutPage from './pages/PublicAboutPage';
import PublicMemorialsPage from './pages/PublicMemorialsPage';
import PublicMemorialDetailPage from './pages/PublicMemorialDetailPage';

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

        {/* Public site */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<PublicHomePage />} />
          <Route path="/about" element={<PublicAboutPage />} />
          <Route path="/memorials" element={<PublicMemorialsPage />} />
          <Route path="/memorials/:id" element={<PublicMemorialDetailPage />} />
          <Route path="/in-memoriam" element={<PublicRotatorPage />} />
        </Route>

        {/* Printable booklet: no navbar/footer */}
        <Route
          path="/reports/export"
          element={
            <ProtectedRoute>
              <ExportBookletPage />
            </ProtectedRoute>
          }
        />

        {/* Forced password change */}
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/change-password" element={<ChangePasswordPage />} />
        </Route>

        {/* Admin site */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="deceased" element={<DeceasedPage />} />
          <Route
            path="memorial/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <MemorialFormPage />
              </ProtectedRoute>
            }
          />
          <Route path="members/:id" element={<MemberProfilePage />} />
          <Route
            path="members/:id/edit"
            element={
              <ProtectedRoute roles={STAFF}>
                <MemberFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="members/:id/deceased"
            element={
              <ProtectedRoute roles={STAFF}>
                <MarkDeceasedPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="members/:id/media/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <AddMediaPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="members/:id/documents/new"
            element={
              <ProtectedRoute roles={STAFF}>
                <AddDocumentPage />
              </ProtectedRoute>
            }
          />
          <Route path="members/:id/tributes/new" element={<AddTributePage />} />
          <Route path="gallery" element={<MediaGalleryPage />} />
          <Route path="tributes" element={<TributesPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route
            path="recycle-bin"
            element={
              <ProtectedRoute roles={SUPERADMIN}>
                <RecycleBinPage />
              </ProtectedRoute>
            }
          />
          <Route path="search" element={<SearchPage />} />
          <Route
            path="users"
            element={
              <ProtectedRoute roles={SUPERADMIN}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route path="error" element={<ErrorPage />} />
        </Route>

        {/* Legacy admin URLs */}
        <Route path="/members" element={<Navigate to="/admin/deceased" replace />} />
        <Route path="/members/new" element={<Navigate to="/admin/memorial/new" replace />} />
        <Route path="/deceased" element={<Navigate to="/admin/deceased" replace />} />
        <Route path="/gallery" element={<Navigate to="/admin/gallery" replace />} />
        <Route path="/tributes" element={<Navigate to="/admin/tributes" replace />} />
        <Route path="/reports" element={<Navigate to="/admin/reports" replace />} />
        <Route path="/recycle-bin" element={<Navigate to="/admin/recycle-bin" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}
