import { Suspense } from 'react';
import { pageMeta } from '@/lib/seo';
import { VerifyForm } from './VerifyForm';

export const metadata = pageMeta({ title: 'Enter your code', description: 'Enter the 6-digit code we sent you.', path: '/verify', noIndex: true });

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyForm />
    </Suspense>
  );
}
