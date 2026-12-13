import { pageMeta } from '@/lib/seo';
import { ForgotForm } from './ForgotForm';

export const metadata = pageMeta({ title: 'Reset password', description: 'Reset your password with a one-time code.', path: '/forgot-password', noIndex: true });

export default function ForgotPasswordPage() {
  return <ForgotForm />;
}
