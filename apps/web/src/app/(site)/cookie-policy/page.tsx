import { PolicyView } from '@/components/PolicyView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('cookie-policy', '/cookie-policy');

export default async function Page() {
  const { page, settings } = await loadSystemPage('cookie-policy');
  return <PolicyView page={page} path="/cookie-policy" settings={settings} />;
}
