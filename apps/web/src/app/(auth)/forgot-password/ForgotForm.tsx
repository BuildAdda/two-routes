'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Input } from '@tworoutes/ui';
import { otpRequestSchema, resetPasswordSchema } from '@tworoutes/shared';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { validateForm, type FieldErrors } from '@/lib/validation';

const RESEND_AFTER = 60;
const MESSAGES = {
  identifier: 'Enter the email or mobile number you signed up with',
  code: 'Enter the 6-digit code',
  password: 'At least 8 characters with a letter and a number',
};

/** Step 1: email/phone → code sent. Step 2: code + new password (with resend). Step 3: done. */
export function ForgotForm() {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [identifier, setIdentifier] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  async function sendCode(id: string) {
    const res = await api<{ devCode?: string }>('/auth/otp/request', { body: { identifier: id, purpose: 'reset' } });
    setDevCode(res.devCode ?? null);
    setWait(RESEND_AFTER);
  }

  async function request(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const id = String(new FormData(e.currentTarget).get('identifier') ?? '').trim();
    setError(null);
    setErrors({});
    const check = validateForm(otpRequestSchema, { identifier: id, purpose: 'reset' }, MESSAGES);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setLoading(true);
    try {
      await sendCode(id);
      setIdentifier(id);
      setStep('reset');
    } catch (err) {
      console.error('Password reset code request failed', err);
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setError(null);
    setInfo(null);
    try {
      await sendCode(identifier);
      setInfo('A new code has been sent.');
    } catch (err) {
      console.error('Password reset code resend failed', err);
      setError(errorMessage(err));
    }
  }

  async function reset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const code = String(form.get('code') ?? '').replace(/\s/g, '');
    const password = String(form.get('password') ?? '');
    const confirm = String(form.get('confirm') ?? '');
    const check = validateForm(resetPasswordSchema, { identifier, code, password }, MESSAGES);
    const local: FieldErrors = check.ok ? {} : { ...check.errors };
    if (!local.password && password !== confirm) local.confirm = 'The two passwords do not match';
    setError(null);
    setInfo(null);
    setErrors(local);
    if (Object.keys(local).length > 0) return;
    setLoading(true);
    try {
      await api('/auth/password/reset', { body: { identifier, code, password } });
      setStep('done');
    } catch (err) {
      console.error('Password reset failed', err);
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (step === 'done') {
    return (
      <>
        <h1 className="text-2xl font-bold text-navy">Password changed</h1>
        <p className="mt-2 text-ink-soft">You can now log in with your new password. For your safety, other devices were logged out.</p>
        <Link href="/login" className="btn btn-primary mt-6 w-full">
          Go to login
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-navy">Reset your password</h1>
      {step === 'request' ? (
        <form onSubmit={request} noValidate className="mt-6 space-y-4">
          <p className="text-ink-soft">Enter your email or mobile number. We will send you a 6-digit code.</p>
          <Input name="identifier" label="Email or mobile number" autoComplete="username" required error={errors.identifier} />
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" block size="lg" loading={loading}>
            Send code
          </Button>
        </form>
      ) : (
        <form onSubmit={reset} noValidate className="mt-6 space-y-4">
          <p className="text-ink-soft">
            If an account exists for <b className="break-all text-ink">{identifier}</b>, we have sent a code by email (and WhatsApp if available). It is valid for 10 minutes.
          </p>
          {devCode && <Alert tone="info">Development mode code: {devCode}</Alert>}
          <Input name="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required error={errors.code} />
          <Input name="password" label="New password" type="password" autoComplete="new-password" required error={errors.password} hint="At least 8 characters with a letter and a number" />
          <Input name="confirm" label="Repeat new password" type="password" autoComplete="new-password" required error={errors.confirm} />
          {error && <Alert tone="error">{error}</Alert>}
          {info && <Alert tone="success">{info}</Alert>}
          <Button type="submit" block size="lg" loading={loading}>
            Save new password
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <button type="button" onClick={resend} disabled={wait > 0} className="inline-flex min-h-[44px] items-center font-semibold text-teal disabled:text-ink-mute">
              {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('request');
                setError(null);
                setInfo(null);
                setErrors({});
              }}
              className="inline-flex min-h-[44px] items-center text-ink-soft underline"
            >
              Use a different email / number
            </button>
          </div>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="inline-flex min-h-[44px] items-center text-teal">
          Back to login
        </Link>
      </p>
    </>
  );
}
