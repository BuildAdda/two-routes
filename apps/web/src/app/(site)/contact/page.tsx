import { ContactDetails } from '@/components/blocks/ContactInfoBlock';
import { ContactForm } from '@/components/ContactForm';
import { StorefrontPageView } from '@/components/StorefrontPageView';
import { hasBlock } from '@/lib/storefront';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('contact', '/contact');

export default async function ContactPage() {
  const { page, settings } = await loadSystemPage('contact');
  const needsForm = !hasBlock(page.blocks, 'contactForm');
  const needsInfo = !hasBlock(page.blocks, 'contactInfo');
  return (
    <StorefrontPageView page={page} path="/contact" settings={settings} childrenFirst>
      {(needsForm || needsInfo) && (
        <div className="container grid gap-10 py-10 lg:grid-cols-[1fr_360px]">
          {needsForm && (
            <section aria-labelledby="form-title" id="contact-form" className="scroll-mt-24 rounded-2xl border border-line p-5 sm:p-6">
              <h2 id="form-title" className="mb-4 text-xl font-semibold text-navy">
                Send a message
              </h2>
              <ContactForm />
            </section>
          )}
          {needsInfo && (
            <aside aria-label="Contact details">
              <ContactDetails ctx={{ settings, path: '/contact', pageTitle: page.title }} />
            </aside>
          )}
        </div>
      )}
    </StorefrontPageView>
  );
}
