'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Input, cn } from '@tworoutes/ui';
import { loginSchema, otpRequestSchema } from '@tworoutes/shared';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { validateForm, type FieldErrors } from '@/lib/validation';

const MESSAGES = { identifier: 'Enter the email or mobile number you signed up with', password: 'Enter your password' };

/** Only same-site paths are allowed as ?next= (prevents open redirects). */
function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/account';
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const identifier = String(form.get('identifier') ?? '').trim();
    const password = String(form.get('password') ?? '');
    setError(null);
    const check =
      mode === 'password'
        ? validateForm(loginSchema, { identifier, password }, MESSAGES)
        : validateForm(otpRequestSchema, { identifier, purpose: 'login' }, MESSAGES);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      if (mode === 'password') {
        await api('/auth/login', { body: { identifier, password } });
        router.replace(safeNext(params.get('next')));
        router.refresh();
        return;
      }
      const res = await api<{ devCode?: string }>('/auth/otp/request', { body: { identifier, purpose: 'login' } });
      const q = new URLSearchParams({ id: identifier, purpose: 'login', next: safeNext(params.get('next')) });
      if (res.devCode) q.set('dev', res.devCode);
      router.push(`/verify?${q.toString()}`);
    } catch (err) {
      console.error('Login failed', { mode, err });
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <>
      <div role="tablist" className="mt-6 grid grid-cols-2 rounded-xl bg-surface p-1 text-sm font-semibold">
        {(['password', 'otp'] as const).map((m) => (
          <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => {
              setMode(m);
              setErrors({});
              setError(null);
            }} className={cn('min-h-[44px] rounded-lg py-2', mode === m ? 'bg-white text-navy shadow-card' : 'text-ink-mute')}>
            {m === 'password' ? 'Password' : 'One-time code'}
          </button>
        ))}
      </div>
      <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
        <Input name="identifier" label="Email or mobile number" autoComplete="username" required error={errors.identifier} />
        {mode === 'password' && <Input name="password" label="Password" type="password" autoComplete="current-password" required error={errors.password} />}
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" block size="lg" loading={loading}>
          {mode === 'password' ? 'Log in' : 'Send code'}
        </Button>
        <div className="flex justify-between text-sm">
          <Link href="/forgot-password" className="inline-flex min-h-[44px] items-center text-teal">
            Forgot password?
          </Link>
          <Link href="/signup" className="inline-flex min-h-[44px] items-center font-semibold text-teal">
            Create account
          </Link>
        </div>
      </form>
    </>
  );
}
