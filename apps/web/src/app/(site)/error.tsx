'use client';

import Link from 'next/link';
import { useEffect } from 'react';

/** Error inside the site layout: header, footer and menu stay usable. */
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[site] page failed to render', { digest: error.digest, message: error.message });
  }, [error]);

  return (
    <div role="alert" className="container flex min-h-[55dvh] flex-col items-center justify-center py-16 text-center">
      <h1 className="text-2xl font-extrabold text-navy">Something went wrong</h1>
      <p className="mt-2 max-w-md text-ink-soft">This page could not be loaded. Please try again in a moment.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="btn btn-primary">
          Try again
        </button>
        <Link href="/" className="btn btn-outline">
          Go home
        </Link>
      </div>
    </div>
  );
}
