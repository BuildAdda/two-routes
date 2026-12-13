'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button } from '@tworoutes/ui';
import { api, errorMessage } from '@tworoutes/ui/api';

export interface ReacceptInfo {
  policies: { slug: string; title: string; version?: string }[];
}

/**
 * Shown when /auth/me says the Terms or Privacy Policy changed since the customer last
 * accepted them. Blocking (the account can't be used until accepted) but polite: links to
 * read the new text and a way to log out instead.
 */
export function ReacceptDialog({ info, onLogout }: { info: ReacceptInfo; onLogout: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    boxRef.current?.querySelector<HTMLElement>('input, button, a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !boxRef.current) return;
      const items = Array.from(boxRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])'));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;
  const policies = info.policies.length > 0 ? info.policies : [{ slug: 'terms', title: 'Terms & Conditions' }, { slug: 'privacy', title: 'Privacy Policy' }];

  async function accept() {
    if (!checked) {
      setError('Please tick the box to confirm you have read the updated documents.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/me/consents/reaccept', { body: { policies: policies.map((p) => ({ slug: p.slug, version: p.version })) } });
      setOpen(false);
      router.refresh();
    } catch (err) {
      console.error('Re-accepting updated policies failed', err);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-modal flex items-end justify-center bg-navy/60 p-0 sm:items-center sm:p-4">
      <div
        ref={boxRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reaccept-title"
        aria-describedby="reaccept-text"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-pop sm:rounded-2xl sm:p-6"
      >
        <h2 id="reaccept-title" className="text-xl font-bold text-navy">
          We have updated our policies
        </h2>
        <p id="reaccept-text" className="mt-2 text-ink-soft">
          To keep using your account, please read and accept the latest version. Nothing changes in your shipments or wallet.
        </p>
        <ul className="mt-4 space-y-1">
          {policies.map((p) => (
            <li key={p.slug}>
              <Link href={`/${p.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center font-medium text-teal underline">
                {p.title}
                {p.version ? ` (version ${p.version})` : ''}
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>
            </li>
          ))}
        </ul>
        <label className="mt-3 flex cursor-pointer items-start gap-3 text-ink">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 rounded border-line text-teal" />
          <span>I have read and agree to the updated Terms &amp; Conditions and Privacy Policy.</span>
        </label>
        {error && (
          <div className="mt-3">
            <Alert tone="error">{error}</Alert>
          </div>
        )}
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onLogout}>
            Log out instead
          </Button>
          <Button onClick={accept} loading={busy}>
            Accept and continue
          </Button>
        </div>
      </div>
    </div>
  );
}
