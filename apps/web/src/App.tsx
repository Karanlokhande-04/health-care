import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { WorkbenchLayout } from '@/components/WorkbenchLayout';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AdminPage } from '@/pages/AdminPage';
import { BillingPage } from '@/pages/BillingPage';
import { DoctorPage } from '@/pages/DoctorPage';
import { LoginPage } from '@/pages/LoginPage';
import { PatientsPage } from '@/pages/PatientsPage';
import { QueuePage } from '@/pages/QueuePage';
import { TokenBoardPage } from '@/pages/TokenBoardPage';
import { WorkbenchHomePage } from '@/pages/WorkbenchHomePage';

function ProtectedRoute({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f2ec] text-xs font-medium text-[#58635f]">
        Verifying session…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }

  return bare ? <>{children}</> : <WorkbenchLayout>{children}</WorkbenchLayout>;
}

function StatusRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f2ec] text-xs font-medium text-[#58635f]">
        Checking status…
      </div>
    );
  }
  return user ? (
    <WorkbenchLayout>
      <WorkbenchHomePage />
    </WorkbenchLayout>
  ) : (
    <WorkbenchHomePage standalone />
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/status" element={<StatusRoute />} />
            <Route path="/board" element={<ProtectedRoute bare><TokenBoardPage /></ProtectedRoute>} />
            <Route path="/queue" element={<ProtectedRoute><QueuePage /></ProtectedRoute>} />
            <Route path="/patients" element={<ProtectedRoute><PatientsPage /></ProtectedRoute>} />
            <Route path="/doctor" element={<ProtectedRoute><DoctorPage /></ProtectedRoute>} />
            <Route path="/billing" element={<ProtectedRoute><BillingPage /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
            <Route path="/" element={<Navigate to="/queue" replace />} />
            <Route path="*" element={<Navigate to="/queue" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
