'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Input } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';

export default function AdminLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    const fd = new FormData(e.currentTarget);
    const identifier = String(fd.get('identifier') ?? '').trim();
    const password = String(fd.get('password') ?? '');
    if (!identifier || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await api('/auth/admin/login', { body: { identifier, password } });
      router.replace('/');
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-6 sm:p-8">
        <p className="text-xl font-semibold text-navy">
          Two<span className="text-teal">Routes</span> <span className="text-sm font-medium text-ink-mute">Admin</span>
        </p>
        <h1 className="mt-4 text-lg font-semibold text-navy">Staff login</h1>
        <form method="post" onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          <Input name="identifier" label="Email" type="email" autoComplete="username" required />
          <Input name="password" label="Password" type="password" autoComplete="current-password" required />
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" block size="lg" loading={loading}>
            Log in
          </Button>
        </form>
      </div>
    </main>
  );
}
