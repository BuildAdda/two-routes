'use client';

import { useEffect, useState } from 'react';
import type { PublicLanes } from '@tworoutes/shared';
import { api, errorMessage } from '@tworoutes/ui/api';
import type { Option } from '@/components/form';
import { ISO_COUNTRIES } from '@tworoutes/shared';

let destCache: Promise<Option[]> | null = null;

const isoOptions = (): Option[] => ISO_COUNTRIES.map((c) => ({ value: c.code, label: c.name, hint: c.code })).sort((a, b) => a.label.localeCompare(b.label));

/** Destination countries the owner has switched on (any staff role can read the public list). */
export function useDestinationOptions(): Option[] {
  const [opts, setOpts] = useState<Option[]>([]);
  useEffect(() => {
    if (!destCache) {
      destCache = api<PublicLanes>('/public/lanes')
        .then((l) => {
          const list = (l?.destinations ?? []).map((d) => ({ value: d.code, label: d.name || d.code, hint: d.code }));
          return list.length > 0 ? list.sort((a, b) => a.label.localeCompare(b.label)) : isoOptions();
        })
        .catch((err: unknown) => {
          console.error('[admin] could not load destination countries:', errorMessage(err));
          destCache = null;
          return isoOptions();
        });
    }
    let alive = true;
    void destCache.then((o) => alive && setOpts(o));
    return () => {
      alive = false;
    };
  }, []);
  return opts;
}
