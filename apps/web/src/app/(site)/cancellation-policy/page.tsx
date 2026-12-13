import { PolicyView } from '@/components/PolicyView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('cancellation-policy', '/cancellation-policy');

export default async function Page() {
  const { page, settings } = await loadSystemPage('cancellation-policy');
  return <PolicyView page={page} path="/cancellation-policy" settings={settings} />;
}
