import type { ReactNode } from 'react';
import type { PageData } from '@/lib/storefront';
import type { SiteSettings } from '@/lib/site';
import { BlockRenderer } from './blocks/BlockRenderer';
import { PageHero } from './PageHero';

interface Props {
  page: PageData;
  path: string;
  settings: SiteSettings;
  /** Breadcrumb after "Home"; defaults to the page title at `path`. */
  crumbs?: { name: string; path: string }[];
  /** Built-in functional part of the route (store list, prohibited list…). */
  children?: ReactNode;
  /** Render the functional part before the CMS blocks (default: after). */
  childrenFirst?: boolean;
  /** Override the hero title (e.g. "Ship from India to Canada"). */
  title?: string;
  intro?: string;
  country?: string;
  heroExtra?: ReactNode;
}

/** Inner page = CMS PageHero + CMS blocks + the route's built-in part. */
export function StorefrontPageView({ page, path, settings, crumbs, children, childrenFirst = false, title, intro, country, heroExtra }: Props) {
  const heading = title ?? page.title;
  return (
    <>
      <PageHero title={heading} intro={intro ?? page.intro} image={page.heroImage} crumbs={crumbs ?? [{ name: page.title, path }]}>
        {heroExtra}
      </PageHero>
      {childrenFirst && children}
      <BlockRenderer blocks={page.blocks} ctx={{ settings, path, pageTitle: heading, country }} />
      {!childrenFirst && children}
    </>
  );
}
