import { PolicyView } from '@/components/PolicyView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('privacy', '/privacy');

export default async function Page() {
  const { page, settings } = await loadSystemPage('privacy');
  return <PolicyView page={page} path="/privacy" settings={settings} />;
}
