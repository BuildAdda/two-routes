'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { contactSchema } from '@tworoutes/shared';
import { Alert, Button, Input, Textarea } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { focusFirstInvalid, validateForm } from '@/lib/validation';

/** The honeypot is checked by the API only (a filled honeypot must look like a normal send to a bot). */
const clientSchema = contactSchema.omit({ website: true });
const FIELD_ORDER = ['name', 'email', 'phone', 'subject', 'message'];

/** Message goes to the owner's email + Admin → Leads; the sender gets an auto-reply. */
export function ContactForm({ source = 'contact' }: { source?: 'contact' | 'support' }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const subjectRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // Unique ids: the form can appear twice on one page (route form + a CMS contact-form block).
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  // Links like /contact?subject=Quote%20for%20Brazil prefill the subject.
  useEffect(() => {
    try {
      const subject = new URLSearchParams(window.location.search).get('subject');
      if (subject && subjectRef.current && !subjectRef.current.value) subjectRef.current.value = subject.slice(0, 120);
    } catch (err) {
      console.warn('Contact form: could not read the subject from the URL', err);
    }
  }, []);

  // After a failed check, put the keyboard on the first field that needs fixing.
  useEffect(() => {
    const invalid = FIELD_ORDER.filter((f) => errors[f]);
    if (invalid.length > 0) focusFirstInvalid(formRef.current, invalid);
  }, [errors]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const raw = Object.fromEntries(new FormData(form).entries());
    const fields = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' ? v : '']));
    setError(null);
    const checked = validateForm(clientSchema, { ...fields, source });
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setState('sending');
    setErrors({});
    try {
      await api('/public/contact', { body: { ...checked.data, website: fields.website ?? '' } });
      setState('sent');
      form.reset();
    } catch (err) {
      console.error('Contact form failed', { source, err });
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
      setState('idle');
    }
  }

  if (state === 'sent') {
    return (
      <Alert tone="success">
        <b>Thank you!</b> Your message has been sent. We have emailed you a copy and will reply within one working day.
      </Alert>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="relative grid gap-4 sm:grid-cols-2">
      <Input id={fid('name')} name="name" label="Your name" autoComplete="name" required maxLength={80} error={errors.name} />
      <Input id={fid('email')} name="email" label="Email" type="email" autoComplete="email" required error={errors.email} />
      <Input id={fid('phone')} name="phone" label="Phone (optional)" type="tel" autoComplete="tel" error={errors.phone} />
      <Input id={fid('subject')} ref={subjectRef} name="subject" label="Subject" required maxLength={120} error={errors.subject} />
      <Textarea id={fid('message')} name="message" label="Message" rows={5} required maxLength={4000} className="sm:col-span-2" error={errors.message} />
      {/* Honeypot: hidden from people, bots fill it in. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor={fid('website')}>Website</label>
        <input id={fid('website')} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {error && (
        <div className="sm:col-span-2">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" loading={state === 'sending'} className="w-full sm:w-auto">
          Send message
        </Button>
      </div>
    </form>
  );
}
