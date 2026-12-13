import { StorefrontPageView } from '@/components/StorefrontPageView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('about', '/about');

export default async function Page() {
  const { page, settings } = await loadSystemPage('about');
  return <StorefrontPageView page={page} path="/about" settings={settings} />;
}
