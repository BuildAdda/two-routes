'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { Alert, Button } from '@tworoutes/ui';

/** Error inside the account area: the account menu stays usable. */
export default function AccountError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[account] page failed to render', { digest: error.digest, message: error.message });
  }, [error]);

  return (
    <div className="max-w-xl space-y-4">
      <Alert tone="error">Something went wrong while showing this page. Please try again.</Alert>
      <div className="flex flex-wrap gap-3">
        <Button onClick={reset}>Try again</Button>
        <Link href="/account" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-teal">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
