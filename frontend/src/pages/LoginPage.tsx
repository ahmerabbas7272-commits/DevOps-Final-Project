import { Link, Navigate, useLocation } from 'react-router-dom';
import { AuthForm } from '../components/AuthForm';
import { useAuth } from '../contexts/AuthContext';
import { AuthLayout } from '../layouts/AuthLayout';

export default function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();
  // After signing in, return to the page the person first asked for.
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />;
  return (
    <AuthLayout title="Sign in" description="Use the email address registered with the university.">
      <AuthForm
        submitLabel="Sign in"
        fields={[
          { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'username' },
          { name: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'current-password' },
        ]}
        onSubmit={(v) => login(String(v.email), String(v.password))}
      />
      <p className="mt-6 text-center">
        <Link to="/forgot-password" className="text-brand-700 font-medium hover:underline">
          Forgot your password?
        </Link>
      </p>
    </AuthLayout>
  );
}
