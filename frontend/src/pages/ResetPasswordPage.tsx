import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthForm } from '../components/AuthForm';
import { PASSWORD_RULE, passwordProblem } from '../components/Field';
import { useFeedback } from '../contexts/FeedbackContext';
import { AuthLayout } from '../layouts/AuthLayout';
import { api } from '../services/api';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const feedback = useFeedback();
  const token = params.get('token');
  if (!token) {
    return (
      <AuthLayout title="This link is incomplete" description="Open the full reset link, or request a new one.">
        <Link to="/forgot-password" className="text-brand-700 font-medium hover:underline">
          Request a new link
        </Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Choose a new password" description="You will be signed out on every other device.">
      <AuthForm
        submitLabel="Save password"
        fields={[
          { name: 'password', label: 'New password', type: 'password', required: true, autoComplete: 'new-password', help: PASSWORD_RULE, validate: passwordProblem },
          {
            name: 'confirm', label: 'Repeat the new password', type: 'password', required: true, autoComplete: 'new-password',
            validate: (v, all) => (v === all.password ? undefined : 'The passwords do not match'),
          },
        ]}
        onSubmit={async (v) => {
          await api.post('/auth/reset-password', { token, password: v.password });
          feedback.success('Password saved. Sign in with your new password');
          navigate('/login', { replace: true });
        }}
      />
    </AuthLayout>
  );
}
