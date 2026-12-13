import { Suspense } from 'react';
import { pageMeta } from '@/lib/seo';
import { LoginForm } from './LoginForm';

export const metadata = pageMeta({ title: 'Log in', description: 'Log in to your TwoRoutes account with password or a one-time code.', path: '/login' });

export default function LoginPage() {
  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Welcome back</h1>
      <p className="mt-1 text-sm text-ink-mute">Log in to your TwoRoutes account.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </>
  );
}
