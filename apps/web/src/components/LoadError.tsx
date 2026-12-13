'use client';

import { Alert, Button } from '@tworoutes/ui';

/** Error state for data that failed to load, with an optional retry (e.g. `reload` from useApi). */
export function LoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="space-y-3">
      <Alert tone="error">{message}</Alert>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
