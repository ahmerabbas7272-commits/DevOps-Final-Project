import { Compass } from 'lucide-react';
import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ButtonLink, Card, EmptyState } from './components/ui';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { FeedbackProvider } from './contexts/FeedbackContext';
import { AppLayout } from './layouts/AppLayout';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import type { Role } from './types';

const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));

const ALL: Role[] = ['ADMIN', 'TEACHER', 'STUDENT'];
const STAFF: Role[] = ['ADMIN', 'TEACHER'];

/** Page addresses, who may open them, and the code to load. The server checks permissions again. */
const PAGES: [path: string, roles: Role[], page: ComponentType][] = [
  ['students', STAFF, lazy(() => import('./pages/StudentsPage'))],
  ['students/:id', STAFF, lazy(() => import('./pages/StudentProfilePage'))],
  ['teachers', ['ADMIN'], lazy(() => import('./pages/TeachersPage'))],
  ['teachers/:id', ['ADMIN'], lazy(() => import('./pages/TeacherProfilePage'))],
  ['departments', ['ADMIN'], lazy(() => import('./pages/DepartmentsPage'))],
  ['departments/:id', ['ADMIN'], lazy(() => import('./pages/DepartmentPage'))],
  ['courses', ALL, lazy(() => import('./pages/CoursesPage'))],
  ['courses/:id', ALL, lazy(() => import('./pages/CoursePage'))],
  ['attendance', ALL, lazy(() => import('./pages/AttendancePage'))],
  ['timetable', ALL, lazy(() => import('./pages/TimetablePage'))],
  ['assignments', ALL, lazy(() => import('./pages/AssignmentsPage'))],
  ['assignments/:id', ALL, lazy(() => import('./pages/AssignmentPage'))],
  ['exams', ALL, lazy(() => import('./pages/ExamsPage'))],
  ['exams/:id', STAFF, lazy(() => import('./pages/ExamPage'))],
  ['results', ['STUDENT'], lazy(() => import('./pages/ResultsPage'))],
  ['fees', ['ADMIN', 'STUDENT'], lazy(() => import('./pages/FeesPage'))],
  ['reports', ['ADMIN'], lazy(() => import('./pages/ReportsPage'))],
  ['activity', ['ADMIN'], lazy(() => import('./pages/ActivityPage'))],
  ['notifications', ALL, lazy(() => import('./pages/NotificationsPage'))],
  ['profile', ALL, lazy(() => import('./pages/ProfilePage'))],
];

const RequireSignIn = () => {
  const { user, checking } = useAuth();
  const { pathname, search } = useLocation();
  if (checking) {
    return (
      <div role="status" className="text-ink-2 flex min-h-dvh items-center justify-center">
        Loading…
      </div>
    );
  }
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: pathname + search }} replace />;
};

const Message = ({ title, message }: { title: string; message: string }) => (
  <Card>
    <EmptyState icon={Compass} title={title} message={message} action={<ButtonLink to="/">Go to the dashboard</ButtonLink>} />
  </Card>
);

const Guard = ({ roles, page: Page }: { roles: Role[]; page: ComponentType }) => {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? (
    <Page />
  ) : (
    <Message title="You do not have access to this page" message="Your account does not include this area. Contact the administration if you think it should." />
  );
};

export const AppRoutes = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/forgot-password" element={<Suspense><ForgotPasswordPage /></Suspense>} />
    <Route path="/reset-password" element={<Suspense><ResetPasswordPage /></Suspense>} />
    <Route element={<RequireSignIn />}>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        {PAGES.map(([path, roles, page]) => (
          <Route key={path} path={path} element={<Guard roles={roles} page={page} />} />
        ))}
        <Route path="*" element={<Message title="Page not found" message="The address may be mistyped, or the page may have moved." />} />
      </Route>
    </Route>
  </Routes>
);

export const App = () => (
  <ErrorBoundary>
    <BrowserRouter>
      <AuthProvider>
        <FeedbackProvider>
          <AppRoutes />
        </FeedbackProvider>
      </AuthProvider>
    </BrowserRouter>
  </ErrorBoundary>
);
