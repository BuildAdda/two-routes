import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="container flex min-h-[70dvh] flex-col items-center justify-center py-16 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy">Page not found</h1>
      <p className="mt-2 max-w-md text-ink-soft">The page you are looking for has moved or does not exist.</p>
      <div className="mt-6 flex gap-3">
        <Link href="/" className="rounded-full bg-navy px-5 py-3 font-semibold text-white">
          Go home
        </Link>
        <Link href="/faqs" className="rounded-xl border border-line px-5 py-3 font-semibold text-navy">
          Help centre
        </Link>
      </div>
    </main>
  );
}
