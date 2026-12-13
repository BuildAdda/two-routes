import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TwoRoutes — Shop India, ship worldwide',
    short_name: 'TwoRoutes',
    start_url: '/account',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0b2545',
    icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
