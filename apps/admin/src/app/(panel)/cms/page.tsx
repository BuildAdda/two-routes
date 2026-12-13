'use client';

import { useState } from 'react';
import { blogPostSchema, faqSchema, storeSchema } from '@tworoutes/shared';
import { PageHeader, StatusBadge, formatDate } from '@tworoutes/ui';
import { CrudManager } from '@/components/CrudManager';
import { Denied } from '@/components/kit';
import { Tabs } from '@/components/form';
import { useStaff } from '@/components/AdminShell';
import { previewUrl } from '@/lib/site';

type Tab = 'blog' | 'faqs' | 'stores';
const TABS: [Tab, string][] = [
  ['blog', 'Blog'],
  ['faqs', 'FAQs'],
  ['stores', 'Stores'],
];
const PREVIEW: Record<Tab, string> = { blog: '/blog', faqs: '/faqs', stores: '/stores' };

const published = (r: Record<string, unknown>) => <StatusBadge status={r.published ? 'active' : 'draft'} />;

export default function CmsPage() {
  const { can } = useStaff();
  const [tab, setTab] = useState<Tab>('blog');
  if (!can('cms')) return <Denied />;

  return (
    <>
      <PageHeader
        title="Blog, FAQs & stores"
        subtitle="Write blog posts, answer common questions and list the Indian stores customers can shop from."
        actions={
          <a href={previewUrl(PREVIEW[tab])} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-[15px] font-semibold text-navy hover:bg-surface">
            Preview on website
          </a>
        }
      />
      <Tabs label="Content type" tabs={TABS} value={tab} onChange={setTab} />

      {tab === 'blog' && (
        <CrudManager
          endpoint="/admin/cms/blog"
          entity="post"
          schema={blogPostSchema}
          defaults={{ published: false, category: 'Guides' }}
          columns={[
            { key: 'title', label: 'Title', render: (r) => <span className="font-medium text-navy">{String(r.title)}</span> },
            { key: 'cat', label: 'Category', render: (r) => String(r.category ?? '-') },
            { key: 'pub', label: 'Status', render: published },
            { key: 'date', label: 'Published', render: (r) => (typeof r.publishedAt === 'string' ? formatDate(r.publishedAt) : '-') },
          ]}
          fields={[
            { name: 'title', label: 'Title', type: 'text', required: true, full: true, hint: 'The headline of the article.' },
            { name: 'slug', label: 'Web address', type: 'text', required: true, hint: 'Lower-case words with hyphens, e.g. how-to-ship-sweets-abroad.' },
            { name: 'category', label: 'Category', type: 'text', required: true, hint: 'e.g. Guides, News, Offers.' },
            { name: 'excerpt', label: 'Short summary', type: 'textarea', rows: 2, required: true, hint: 'One or two sentences shown on the blog list and in Google.' },
            { name: 'coverImage', label: 'Cover picture', type: 'image', folder: 'blog', hint: 'Wide picture at the top of the article: 1200×630.' },
            { name: 'body', label: 'Article', type: 'html', hint: 'Use Heading for each part of the article.' },
            { name: 'tags', label: 'Tags', type: 'tags', hint: 'Separate with commas, e.g. customs, food.' },
            { name: 'seo.title', label: 'Google title (optional)', type: 'text', hint: 'Leave empty to use the article title. Best under 60 characters.' },
            { name: 'seo.description', label: 'Google description (optional)', type: 'text', hint: 'Leave empty to use the short summary.' },
            { name: 'published', label: 'Published', type: 'checkbox', hint: 'Untick to keep it as a draft.' },
          ]}
        />
      )}
      {tab === 'faqs' && (
        <CrudManager
          endpoint="/admin/cms/faqs"
          entity="FAQ"
          schema={faqSchema}
          defaults={{ published: true, order: 0 }}
          columns={[
            { key: 'q', label: 'Question', render: (r) => <span className="font-medium text-navy">{String(r.question)}</span> },
            { key: 'cat', label: 'Topic', render: (r) => String(r.category) },
            { key: 'order', label: 'Order', render: (r) => String(r.order ?? 0) },
            { key: 'pub', label: 'Status', render: published },
          ]}
          fields={[
            { name: 'question', label: 'Question', type: 'text', required: true, full: true, hint: 'Write it the way a customer would ask.' },
            { name: 'answer', label: 'Answer', type: 'textarea', rows: 5, required: true, hint: 'Short and clear. Plain text.' },
            { name: 'category', label: 'Topic', type: 'text', required: true, hint: 'e.g. Shipping, Payments, Customs. Used to group questions.' },
            { name: 'order', label: 'Order', type: 'number', hint: 'Lower numbers show first.' },
            { name: 'published', label: 'Published', type: 'checkbox', hint: 'Untick to hide this question.' },
          ]}
        />
      )}
      {tab === 'stores' && (
        <CrudManager
          endpoint="/admin/cms/stores"
          entity="store"
          schema={storeSchema}
          defaults={{ published: true, order: 0 }}
          columns={[
            { key: 'logo', label: 'Logo', render: (r) => (r.logo ? <img src={String(r.logo)} alt="" className="h-8 w-16 object-contain" /> : '-') },
            { key: 'name', label: 'Store', render: (r) => <span className="font-medium text-navy">{String(r.name)}</span> },
            { key: 'cat', label: 'Category', render: (r) => String(r.category) },
            { key: 'url', label: 'Website', render: (r) => <span className="text-sm">{String(r.url)}</span> },
            { key: 'pub', label: 'Status', render: published },
          ]}
          fields={[
            { name: 'name', label: 'Store name', type: 'text', required: true, hint: 'e.g. Myntra' },
            { name: 'url', label: 'Website', type: 'url', required: true, hint: 'Full address starting with https://' },
            { name: 'category', label: 'Category', type: 'text', required: true, hint: 'e.g. Fashion, Electronics, Food.' },
            { name: 'order', label: 'Order', type: 'number', hint: 'Lower numbers show first.' },
            { name: 'logo', label: 'Logo', type: 'image', folder: 'stores', hint: 'SVG or PNG with a clear background.' },
            { name: 'published', label: 'Show on website', type: 'checkbox', hint: 'Untick to hide this store.' },
          ]}
        />
      )}
    </>
  );
}
