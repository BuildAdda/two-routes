import { StorefrontPageView } from '@/components/StorefrontPageView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('how-it-works', '/how-it-works');

export default async function Page() {
  const { page, settings } = await loadSystemPage('how-it-works');
  return <StorefrontPageView page={page} path="/how-it-works" settings={settings} />;
}
