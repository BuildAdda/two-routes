import { ContactForm } from '@/components/ContactForm';
import { FaqSearch } from '@/components/FaqSearch';
import { JsonLd } from '@/components/JsonLd';
import { StorefrontPageView } from '@/components/StorefrontPageView';
import { getFaqs } from '@/lib/content';
import { hasBlock } from '@/lib/storefront';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 300;
export const generateMetadata = systemPageMetadata('faqs', '/faqs');

function SupportForm() {
  return (
    <aside aria-labelledby="support-form" className="h-fit rounded-2xl border border-line bg-white p-5">
      <h2 id="support-form" className="text-lg font-semibold text-navy">
        Still need help?
      </h2>
      <p className="mb-4 mt-1 text-ink-mute">Send a support request and our team will reply by email.</p>
      <ContactForm source="support" />
    </aside>
  );
}

export default async function FaqsPage() {
  const { page, settings } = await loadSystemPage('faqs');
  // If the CMS page has its own FAQ block, use it; otherwise show the full searchable help centre.
  if (hasBlock(page.blocks, 'faqList')) {
    return (
      <StorefrontPageView page={page} path="/faqs" settings={settings}>
        <div className="container max-w-3xl pb-14">
          <SupportForm />
        </div>
      </StorefrontPageView>
    );
  }
  const faqs = await getFaqs();
  return (
    <StorefrontPageView page={page} path="/faqs" settings={settings} childrenFirst>
      <div className="container grid gap-10 py-10 lg:grid-cols-[1fr_380px]">
        <FaqSearch faqs={faqs} />
        <SupportForm />
      </div>
      {faqs.length > 0 && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
          }}
        />
      )}
    </StorefrontPageView>
  );
}
