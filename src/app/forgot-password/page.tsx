import type { Metadata } from 'next';
import { AuthShell } from '@/components/layout/auth-shell';
import { ForgotPasswordForm } from '@/features/identity/forgot-password-form';

export const metadata: Metadata = {
  title: 'Reset your password',
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      description="Enter the email address you sign in with and we'll send you a link to choose a new password."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
