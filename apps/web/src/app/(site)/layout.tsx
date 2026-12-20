import type { ReactNode } from 'react';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import { ChatWidget } from '@/components/ChatWidget';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { Logo } from '@/components/Logo';
import { ScrollReveal } from '@/components/ScrollReveal';
import { getSiteSettings } from '@/lib/site';

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const settings = await getSiteSettings();
  return (
    <>
      <AnnouncementBar announcement={settings.branding.announcement} />
      <Header navigation={settings.navigation} logo={<Logo image={settings.branding.logo} name={settings.site.companyName} priority />} />
      <main id="main" tabIndex={-1} className="min-h-[60vh] focus:outline-none">
        {children}
      </main>
      <Footer settings={settings} />
      <ChatWidget />
      <ScrollReveal />
    </>
  );
}
