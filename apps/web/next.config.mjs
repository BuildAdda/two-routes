import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
// Monorepo: load the shared root .env (Next.js only reads env files inside the app folder).
const rootEnv = path.join(root, '.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const apiOrigin = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

/**
 * Hosts whose images next/image may optimise: the API (media is served from
 * `${API_PUBLIC_URL}/api/media/...`), the site itself, and any extra hosts in
 * IMAGE_HOSTS (comma separated, e.g. "cdn.example.com"). Other URLs render unoptimised.
 */
function toPattern(value) {
  try {
    const u = new URL(value);
    return { protocol: u.protocol.replace(':', ''), hostname: u.hostname, port: u.port, host: u.host };
  } catch (err) {
    // Not a URL (empty/misconfigured env): skip it rather than break the build.
    console.warn(`[next.config] ignoring invalid image host "${value}": ${err.message}`);
    return null;
  }
}
const imageSources = [
  process.env.API_PUBLIC_URL ?? 'http://localhost:4000',
  process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
  ...(process.env.IMAGE_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean)
    .map((h) => (h.includes('://') ? h : `https://${h}`)),
]
  .map(toPattern)
  .filter(Boolean);

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  transpilePackages: ['@tworoutes/ui', '@tworoutes/shared'],
  poweredByHeader: false,
  reactStrictMode: true,
  env: {
    // Read by src/lib/images.ts (server + browser) to decide what next/image may optimise.
    NEXT_PUBLIC_IMAGE_HOSTS: [...new Set(imageSources.flatMap((p) => [p.host, p.hostname]))].join(','),
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [360, 414, 640, 768, 1024, 1280, 1536, 1920],
    minimumCacheTTL: 86400,
    // Media library SVGs (Drive ids have no extension, so they can reach the optimiser): served as-is, sandboxed.
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: imageSources.map(({ protocol, hostname, port }) => ({ protocol, hostname, port, pathname: '/**' })),
  },
  // In development /api is proxied to the API; in Docker nginx does this. `fallback` so the web's own
  // /api routes (revalidate, media proxy for next/image) win over the proxy, dynamic ones included.
  async rewrites() {
    return { fallback: [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }] };
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
