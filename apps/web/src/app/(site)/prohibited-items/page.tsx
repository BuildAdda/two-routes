import { EmptyState } from '@tworoutes/ui';
import { StorefrontPageView } from '@/components/StorefrontPageView';
import { serverGet } from '@/lib/server-api';
import { loadSystemPage, systemPageMetadata } from '@/lib/system-page';

export const revalidate = 600;
export const generateMetadata = systemPageMetadata('prohibited-items', '/prohibited-items');

interface Item {
  _id: string;
  name: string;
  countries?: string[];
  level: 'block' | 'warn';
  note?: string;
}

export default async function ProhibitedPage() {
  const [{ page, settings }, raw] = await Promise.all([
    loadSystemPage('prohibited-items'),
    serverGet<Item[]>('/public/prohibited', { revalidate: 600, tags: ['prohibited', 'settings'] }),
  ]);
  const items = (Array.isArray(raw) ? raw : []).filter((i) => i?._id && i.name);
  const names = new Map(settings.lanes.destinations.map((d) => [d.code, d.name]));
  const countryName = (code: string) => (code === '*' ? 'All countries' : (names.get(code) ?? code));
  const blocked = items.filter((i) => i.level === 'block');
  const restricted = items.filter((i) => i.level === 'warn');

  const list = (rows: Item[]) => (
    <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
      {rows.map((i) => (
        <li key={i._id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <span>
            <span className="block font-medium text-navy">{i.name}</span>
            {i.note && <span className="block text-sm text-ink-mute">{i.note}</span>}
          </span>
          <span className="text-sm text-ink-soft sm:max-w-[50%] sm:text-right">{(i.countries?.length ? i.countries : ['*']).map(countryName).join(', ')}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <StorefrontPageView page={page} path="/prohibited-items" settings={settings} childrenFirst>
      <div className="container space-y-10 py-10">
        {items.length === 0 && <EmptyState title="List is being updated" text="Please contact us before you buy if you are unsure about an item." />}
        {blocked.length > 0 && (
          <section aria-labelledby="not-allowed">
            <h2 id="not-allowed" className="mb-3 text-xl font-bold text-navy">
              Not allowed
            </h2>
            {list(blocked)}
          </section>
        )}
        {restricted.length > 0 && (
          <section aria-labelledby="with-checks">
            <h2 id="with-checks" className="mb-1 text-xl font-bold text-navy">
              Allowed with checks
            </h2>
            <p className="mb-3 text-ink-mute">These may need a prescription, invoice or extra paperwork in some countries.</p>
            {list(restricted)}
          </section>
        )}
      </div>
    </StorefrontPageView>
  );
}
