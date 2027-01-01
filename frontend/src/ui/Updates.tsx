import { useEffect, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { count } from './format';

interface Waiting {
  waiting: number;
  seconds: number;
}

/** What the background job still has to read, as of the last opening of the menu. */
export function Updates({ open }: { open: boolean }) {
  const api = useApi();
  const [updates, setUpdates] = useState<Waiting>();

  useEffect(() => {
    if (!open) return;
    let active = true;
    api.get('/api/updates').then(
      (read) => {
        if (active) setUpdates(read as Waiting);
      },
      () => {
        // Only an indication: the menu works without it.
        if (active) setUpdates(undefined);
      },
    );
    return () => {
      active = false;
    };
  }, [api, open]);

  return <p role="status">{updates && describe(updates)}</p>;
}

function describe({ waiting, seconds }: Waiting): string {
  if (waiting === 0) return 'Tout est à jour.';
  const updates = count(waiting, 'mise à jour', 'mises à jour');
  return `${updates} en attente, ${duration(seconds)}.`;
}

function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `environ ${String(minutes)} min`;
  return `environ ${String(Math.round(minutes / 60))} h`;
}
