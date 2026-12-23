import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import { Layout } from '@/components/layout/Layout';
import { AuthProvider } from '@/context/AuthContext';
import { ClinicProvider } from '@/context/ClinicContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { QueryProvider } from '@/api/QueryProvider';
import { useRealTimeUpdates } from '@/hooks/useWebSocket';
import { useAuth } from '@/context/AuthContext';

const HomePage = lazy(() => import('@/pages/HomePage').then((m) => ({ default: m.HomePage })));
const ServicesPage = lazy(() => import('@/pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const ServiceDetailPage = lazy(() => import('@/pages/ServiceDetailPage').then((m) => ({ default: m.ServiceDetailPage })));
const DoctorsPage = lazy(() => import('@/pages/DoctorsPage').then((m) => ({ default: m.DoctorsPage })));
const AppointmentsPage = lazy(() => import('@/pages/AppointmentsPage').then((m) => ({ default: m.AppointmentsPage })));
const PortalPage = lazy(() => import('@/pages/PortalPage').then((m) => ({ default: m.PortalPage })));
const AboutPage = lazy(() => import('@/pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('@/pages/ContactPage').then((m) => ({ default: m.ContactPage })));
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="relative flex h-12 w-12">
          <svg className="animate-spin h-full w-full text-teal-600" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" strokeDasharray="31.4 31.4" strokeLinecap="round" />
          </svg>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading page…</p>
      </div>
    </div>
  );
}

function RouteWrapper({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary fallback={<PageLoader />}>
      <Suspense fallback={<PageLoader />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

// Real-time updates initializer - connects WebSocket when authenticated
function RealTimeInitializer() {
  const { isAuthenticated } = useAuth();
  const { isConnected, reconnect } = useRealTimeUpdates();

  useEffect(() => {
    if (isAuthenticated && !isConnected) {
      reconnect();
    }
  }, [isAuthenticated, isConnected, reconnect]);

  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <ClinicProvider>
            <QueryProvider>
              <BrowserRouter>
                <Layout>
                  <RealTimeInitializer />
                  <Routes>
                    <Route path="/" element={<RouteWrapper><HomePage /></RouteWrapper>} />
                    <Route path="/services" element={<RouteWrapper><ServicesPage /></RouteWrapper>} />
                    <Route path="/services/:slug" element={<RouteWrapper><ServiceDetailPage /></RouteWrapper>} />
                    <Route path="/doctors" element={<RouteWrapper><DoctorsPage /></RouteWrapper>} />
                    <Route path="/appointments" element={<RouteWrapper><AppointmentsPage /></RouteWrapper>} />
                    <Route path="/portal" element={<RouteWrapper><PortalPage /></RouteWrapper>} />
                    <Route path="/about" element={<RouteWrapper><AboutPage /></RouteWrapper>} />
                    <Route path="/contact" element={<RouteWrapper><ContactPage /></RouteWrapper>} />
                    <Route path="/login" element={<RouteWrapper><LoginPage /></RouteWrapper>} />
                    <Route path="/register" element={<RouteWrapper><RegisterPage /></RouteWrapper>} />
                    <Route path="/forgot-password" element={<RouteWrapper><ForgotPasswordPage /></RouteWrapper>} />
                    <Route path="*" element={<RouteWrapper><NotFoundPage /></RouteWrapper>} />
                  </Routes>
                </Layout>
              </BrowserRouter>
            </QueryProvider>
          </ClinicProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}