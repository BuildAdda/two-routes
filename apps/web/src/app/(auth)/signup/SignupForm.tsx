'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Input } from '@tworoutes/ui';
import { registerSchema } from '@tworoutes/shared';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { validateForm, type FieldErrors } from '@/lib/validation';

const MESSAGES = {
  name: 'Enter your full name',
  password: 'At least 8 characters with a letter and a number',
  acceptTerms: 'Please accept the Terms & Conditions and Privacy Policy to create your account.',
};

export function SignupForm() {
  const router = useRouter();
  const termsRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const acceptTerms = form.get('acceptTerms') === 'on';
    const body = {
      name: String(form.get('name') ?? '').trim(),
      email: String(form.get('email') ?? '').trim(),
      phone: String(form.get('phone') ?? '').trim(),
      password: String(form.get('password') ?? ''),
      acceptTerms,
      marketingOptIn: form.get('marketingOptIn') === 'on',
    };
    setError(null);
    const check = validateForm(registerSchema, body, MESSAGES);
    if (!check.ok) {
      setErrors(check.errors);
      if (check.errors.acceptTerms && Object.keys(check.errors).length === 1) termsRef.current?.focus();
      return;
    }
    setLoading(true);
    setErrors({});
    try {
      const res = await api<{ devCode?: string }>('/auth/register', { body });
      const params = new URLSearchParams({ id: body.email, purpose: 'verify' });
      if (res.devCode) params.set('dev', res.devCode);
      router.push(`/verify?${params.toString()}`);
    } catch (err) {
      console.error('Signup failed', { email: body.email, err });
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
      <Input name="name" label="Full name" autoComplete="name" required error={errors.name} />
      <Input name="email" label="Email" type="email" autoComplete="email" inputMode="email" required error={errors.email} />
      <Input name="phone" label="Mobile / WhatsApp number" type="tel" autoComplete="tel" placeholder="+1 555 123 4567" required error={errors.phone} hint="Include your country code" />
      <Input name="password" label="Password" type="password" autoComplete="new-password" hint="At least 8 characters with a letter and a number" required error={errors.password} />

      <div className="space-y-3 rounded-xl bg-surface p-3">
        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
          <input
            ref={termsRef}
            type="checkbox"
            name="acceptTerms"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.acceptTerms) || undefined}
            aria-describedby={errors.acceptTerms ? 'acceptTerms-error' : undefined}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-line text-teal focus:ring-teal/30"
          />
          <span>
            I agree to the{' '}
            <Link href="/terms" className="font-medium text-teal underline" target="_blank" rel="noopener noreferrer">
              Terms &amp; Conditions
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="font-medium text-teal underline" target="_blank" rel="noopener noreferrer">
              Privacy Policy
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
            . <span className="text-ink-mute">(required)</span>
          </span>
        </label>
        {errors.acceptTerms && (
          <p id="acceptTerms-error" role="alert" className="text-sm text-red-700">
            {errors.acceptTerms}
          </p>
        )}
        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-soft">
          <input type="checkbox" name="marketingOptIn" className="mt-0.5 h-5 w-5 shrink-0 rounded border-line text-teal focus:ring-teal/30" />
          <span>Send me offers and festival deals on WhatsApp and email. (optional — you can change this any time in your profile)</span>
        </label>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" block size="lg" loading={loading}>
        Create account
      </Button>
      <p className="text-center text-sm text-ink-mute">
        Already have an account?{' '}
        <Link href="/login" className="inline-flex min-h-[44px] items-center font-semibold text-teal">
          Log in
        </Link>
      </p>
    </form>
  );
}
