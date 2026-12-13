import { PolicyView } from '@/components/PolicyView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('shipping-policy', '/shipping-policy');

export default async function Page() {
  const { page, settings } = await loadSystemPage('shipping-policy');
  return <PolicyView page={page} path="/shipping-policy" settings={settings} />;
}
