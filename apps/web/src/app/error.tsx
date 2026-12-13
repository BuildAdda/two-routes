'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="container flex min-h-[70dvh] flex-col items-center justify-center py-16 text-center">
      <h1 className="text-2xl font-extrabold text-navy">Something went wrong</h1>
      <p className="mt-2 max-w-md text-ink-soft">Please try again. If it keeps happening, contact our support team.</p>
      <button type="button" onClick={reset} className="mt-6 rounded-full bg-navy px-5 py-3 font-semibold text-white">
        Try again
      </button>
    </main>
  );
}
