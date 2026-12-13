'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Input } from '@tworoutes/ui';
import { otpVerifySchema } from '@tworoutes/shared';
import { api, errorMessage } from '@tworoutes/ui/api';
import { validateForm } from '@/lib/validation';

const RESEND_AFTER = 60;

export function VerifyForm() {
  const router = useRouter();
  const params = useSearchParams();
  const identifier = params.get('id') ?? '';
  const purpose = params.get('purpose') === 'login' ? 'login' : 'verify';
  const next = params.get('next');
  const [devCode, setDevCode] = useState(params.get('dev'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | undefined>();
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_AFTER);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? '').replace(/\s/g, '');
    setInfo(null);
    setError(null);
    const check = validateForm(otpVerifySchema, { identifier, purpose, code }, { code: 'Enter the 6-digit code we sent you.' });
    if (!check.ok) {
      setCodeError(check.errors.code);
      if (!check.errors.code) setError('This link is incomplete. Please log in again.');
      return;
    }
    setCodeError(undefined);
    setLoading(true);
    try {
      await api('/auth/otp/verify', { body: { identifier, purpose, code } });
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/account');
      router.refresh();
    } catch (err) {
      console.error('Code verification failed', { purpose, err });
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  async function resend() {
    setError(null);
    setInfo(null);
    try {
      const res = await api<{ devCode?: string }>('/auth/otp/request', { body: { identifier, purpose } });
      if (res.devCode) setDevCode(res.devCode);
      setInfo('A new code has been sent.');
      setWait(RESEND_AFTER);
    } catch (err) {
      console.error('Code resend failed', { purpose, err });
      setError(errorMessage(err));
    }
  }

  if (!identifier) return <Alert tone="error">This link is incomplete. Please log in again.</Alert>;

  return (
    <>
      <h1 className="text-2xl font-bold text-navy">{purpose === 'verify' ? 'Verify your email' : 'Enter your code'}</h1>
      <p className="mt-1 text-sm text-ink-mute">
        We sent a 6-digit code to <b className="text-ink">{identifier}</b> (and WhatsApp if available).
      </p>
      {devCode && (
        <div className="mt-4">
          <Alert tone="info">Development mode code: {devCode}</Alert>
        </div>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
        <Input name="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus error={codeError} />
        {error && <Alert tone="error">{error}</Alert>}
        {info && <Alert tone="success">{info}</Alert>}
        <Button type="submit" block size="lg" loading={loading}>
          Continue
        </Button>
        <p className="text-center text-sm text-ink-mute">
          Didn&apos;t get it?{' '}
          <button type="button" onClick={resend} disabled={wait > 0} className="inline-flex min-h-[44px] items-center font-semibold text-teal disabled:text-ink-mute">
            {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
          </button>
        </p>
        {purpose === 'verify' && (
          <p className="text-center text-sm">
            <button type="button" onClick={() => router.push('/account')} className="inline-flex min-h-[44px] items-center text-ink-mute underline">
              Skip for now
            </button>
          </p>
        )}
      </form>
    </>
  );
}
