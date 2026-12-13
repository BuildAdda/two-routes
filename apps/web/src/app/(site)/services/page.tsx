import { StorefrontPageView } from '@/components/StorefrontPageView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('services', '/services');

export default async function Page() {
  const { page, settings } = await loadSystemPage('services');
  return <StorefrontPageView page={page} path="/services" settings={settings} />;
}
