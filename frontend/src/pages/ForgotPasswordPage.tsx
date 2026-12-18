import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthForm } from '../components/AuthForm';
import { AuthLayout } from '../layouts/AuthLayout';
import { api } from '../services/api';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const back = (
    <p className="mt-6 text-center">
      <Link to="/login" className="text-brand-700 font-medium hover:underline">
        Back to sign in
      </Link>
    </p>
  );
  if (sent) {
    return (
      <AuthLayout title="Request received" description="If that email belongs to an active account, a reset has been started.">
        <div className="bg-brand-50 flex gap-3 rounded-xl p-4">
          <MailCheck className="text-brand-600 mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="leading-relaxed">
            The administration has been notified and can give you a reset link or a temporary password. The link works for 30 minutes.
          </p>
        </div>
        {back}
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Reset your password" description="Enter your email and we will start a password reset for your account.">
      <AuthForm
        submitLabel="Request a reset"
        fields={[{ name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'username' }]}
        onSubmit={async (v) => {
          await api.post('/auth/forgot-password', { email: v.email });
          setSent(true);
        }}
      />
      {back}
    </AuthLayout>
  );
}
