import { ImageResponse } from 'next/og';
import { getSiteSettings } from '@/lib/site';

export const revalidate = 86400;

/** Default social share image (used when Admin → Branding has no OG image). */
export async function GET() {
  const { branding, site } = await getSiteSettings();
  const [first, ...rest] = (branding.defaultTitle || site.companyName).split(/\s+[—|-]\s+/);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: '#0b2545', color: '#fff' }}>
        <div style={{ fontSize: 40, fontWeight: 800, display: 'flex', color: '#f19d37' }}>{site.companyName}</div>
        <div style={{ fontSize: 68, fontWeight: 800, marginTop: 24, lineHeight: 1.1, display: 'flex' }}>{rest.length > 0 ? rest.join(' — ') : first}</div>
        <div style={{ fontSize: 30, marginTop: 24, color: '#c4ebe6', display: 'flex' }}>{(branding.defaultDescription ?? '').slice(0, 120)}</div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
