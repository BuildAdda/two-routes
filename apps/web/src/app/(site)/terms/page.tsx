import { PolicyView } from '@/components/PolicyView';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('terms', '/terms');

export default async function Page() {
  const { page, settings } = await loadSystemPage('terms');
  return <PolicyView page={page} path="/terms" settings={settings} />;
}
