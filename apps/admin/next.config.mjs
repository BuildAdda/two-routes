import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
// Monorepo: load the shared root .env (Next.js only reads env files inside the app folder).
const rootEnv = path.join(root, '.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const apiOrigin = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
// Public website URL for preview links (build-time). Docker passes NEXT_PUBLIC_WEB_URL as a build arg.
const webUrl = process.env.NEXT_PUBLIC_WEB_URL || process.env.WEB_URL || 'http://localhost:3000';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  transpilePackages: ['@tworoutes/ui', '@tworoutes/shared'],
  poweredByHeader: false,
  env: { NEXT_PUBLIC_WEB_URL: webUrl },
  reactStrictMode: true,
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  // In development /api is proxied to the API; in Docker nginx does this.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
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
