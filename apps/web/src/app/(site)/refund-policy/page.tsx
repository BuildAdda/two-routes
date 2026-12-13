import { PolicyView } from '@/components/PolicyView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('refund-policy', '/refund-policy');

export default async function Page() {
  const { page, settings } = await loadSystemPage('refund-policy');
  return <PolicyView page={page} path="/refund-policy" settings={settings} />;
}
