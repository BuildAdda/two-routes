import Link from 'next/link';

/** 404 inside the site layout (header, footer and menu stay available). */
export default function SiteNotFound() {
  return (
    <div className="container flex min-h-[55dvh] flex-col items-center justify-center py-16 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy">Page not found</h1>
      <p className="mt-2 max-w-md text-ink-soft">The page you are looking for has moved or does not exist.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/" className="btn btn-primary">
          Go home
        </Link>
        <Link href="/ship-to" className="btn btn-outline">
          Countries we ship to
        </Link>
        <Link href="/faqs" className="btn btn-outline">
          Help centre
        </Link>
      </div>
    </div>
  );
}
