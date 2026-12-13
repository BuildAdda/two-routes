'use client';

import { useEffect, useState } from 'react';
import type { PublicLanes } from '@tworoutes/shared';
import { api, errorMessage } from '@tworoutes/ui/api';
import { sortByName } from './format';

export interface ClientSettings {
  payments: { mock: boolean; razorpay: boolean; stripe: boolean };
  lanes: PublicLanes;
  policies: { slug: string; title: string; version?: string }[];
}

let cache: Promise<ClientSettings> | null = null;

function load(): Promise<ClientSettings> {
  if (!cache) {
    cache = api<Partial<ClientSettings> & { lanes?: Partial<PublicLanes> }>('/public/settings')
      .then((raw) => ({
        payments: { mock: Boolean(raw?.payments?.mock), razorpay: Boolean(raw?.payments?.razorpay), stripe: Boolean(raw?.payments?.stripe) },
        lanes: {
          origins: Array.isArray(raw?.lanes?.origins) ? raw.lanes.origins : [],
          destinations: Array.isArray(raw?.lanes?.destinations) ? raw.lanes.destinations : [],
          defaultOrigin: raw?.lanes?.defaultOrigin ?? raw?.lanes?.origins?.[0]?.code ?? null,
        },
        policies: Array.isArray(raw?.policies) ? raw.policies : [],
      }))
      .catch((err: unknown) => {
        cache = null; // allow a retry on the next mount
        throw err;
      });
  }
  return cache;
}

/** Public settings (lanes, enabled payment gateways) for client pages; one request per page load. */
export function usePublicSettings() {
  const [data, setData] = useState<ClientSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    load()
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((err: unknown) => {
        console.error('Could not load site settings', err);
        if (alive) setError(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, []);
  return { data, error, loading: !data && !error };
}

/** Destinations as <Select> options, A–Z. */
export function destinationOptions(lanes: PublicLanes | undefined, keep?: string) {
  const list = sortByName((lanes?.destinations ?? []).filter((d) => d?.code));
  const options = list.map((d) => ({ value: d.code, label: d.name || d.code }));
  // An old address may point at a country that was switched off: keep it visible so the form is honest.
  if (keep && !options.some((o) => o.value === keep)) options.unshift({ value: keep, label: `${keep} (no longer served)` });
  return options;
}

export function originLabel(lanes: PublicLanes | undefined): { name: string; adjective: string } {
  const origins = lanes?.origins ?? [];
  const o = origins.find((x) => x?.code === lanes?.defaultOrigin) ?? origins[0];
  const name = o?.name ?? 'India';
  return { name, adjective: o?.code === 'IN' || name === 'India' ? 'Indian' : name };
}
