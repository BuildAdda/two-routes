'use client';

import { useState } from 'react';

const pill = 'inline-flex min-h-[44px] items-center rounded-full border border-line px-4 font-medium text-navy hover:bg-surface';

export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const text = encodeURIComponent(`${title} ${url}`);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch (err) {
      console.warn('Copy link failed', err);
      setStatus('failed');
    }
    window.setTimeout(() => setStatus('idle'), 2500);
  }

  return (
    <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-6 text-sm">
      <span className="text-ink-mute">Share:</span>
      <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center rounded-full bg-[#0f7a3d] px-4 font-medium text-white">
        WhatsApp
      </a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" className={pill}>
        Facebook
      </a>
      <a href={`https://x.com/intent/post?text=${text}`} target="_blank" rel="noopener noreferrer" className={pill}>
        X
      </a>
      <button type="button" onClick={copy} className={pill}>
        {status === 'copied' ? 'Copied!' : status === 'failed' ? 'Could not copy — select the address bar' : 'Copy link'}
      </button>
      <span className="sr-only" aria-live="polite">
        {status === 'copied' ? 'Link copied' : status === 'failed' ? 'Could not copy the link' : ''}
      </span>
    </div>
  );
}
