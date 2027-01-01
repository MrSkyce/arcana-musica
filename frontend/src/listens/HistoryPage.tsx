import { useCallback, useEffect, useRef, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { formatDay } from '../ui/format';
import { useKept } from '../ui/trail';
import { fetchListens, type Listen } from './api';
import { ListenRow } from './ListenRow';
import { SyncPanel } from './SyncPanel';

function groupByDay(listens: Listen[]): [string, Listen[]][] {
  const days = new Map<string, Listen[]>();
  for (const listen of listens) {
    const day = formatDay(listen.listenedAt);
    const group = days.get(day);
    if (group) group.push(listen);
    else days.set(day, [listen]);
  }
  return [...days];
}

export function HistoryPage() {
  const api = useApi();
  const [listens, setListens] = useKept<Listen[]>('listens', []);
  // Undefined until the first page is loaded, null after the last one.
  const [next, setNext] = useKept<string | null | undefined>('next', undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  const length = useRef(0);
  useEffect(() => {
    length.current = listens.length;
  }, [listens]);

  const load = useCallback(
    async (before: string | null) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      setError(undefined);
      try {
        const loaded: Listen[] = [];
        let following = before;
        // From the start, as far as what is shown: the place of the user does not move.
        do {
          const page = await fetchListens(api, following);
          loaded.push(...page.listens);
          following = page.next;
        } while (before === null && following !== null && loaded.length < length.current);
        setListens((shown) => (before === null ? loaded : [...shown, ...loaded]));
        setNext(following);
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    [api, setListens, setNext],
  );

  const reload = useCallback(() => void load(null), [load]);

  useEffect(() => {
    const first = setTimeout(reload, 0);
    return () => {
      clearTimeout(first);
    };
  }, [reload]);

  // Loads the next page when the end of the list comes into view.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!next || error || loading || !end.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // A slow phone reports several positions at once: out of sight, then in sight.
        if (entries.some(({ isIntersecting }) => isIntersecting)) void load(next);
      },
      { rootMargin: '400px' },
    );
    observer.observe(end.current);
    return () => {
      observer.disconnect();
    };
  }, [next, error, loading, load]);

  // The same track may appear several times.
  function showLoved(trackId: string, loved: boolean) {
    setListens((shown) =>
      shown.map((listen) => (listen.trackId === trackId ? { ...listen, loved } : listen)),
    );
  }

  function forget(id: string) {
    setListens((shown) => shown.filter((listen) => listen.id !== id));
  }

  return (
    <section>
      <h1>Écoutes</h1>
      <SyncPanel onFinished={reload} />

      {next === null && listens.length === 0 && (
        <p className="muted">
          Aucune écoute pour l’instant. Synchronisez ListenBrainz ou importez un historique depuis
          le menu.
        </p>
      )}
      {groupByDay(listens).map(([day, items]) => (
        <section key={day}>
          <h2>{day}</h2>
          <ul className="listens">
            {items.map((listen) => (
              <ListenRow key={listen.id} listen={listen} onLoved={showLoved} onDeleted={forget} />
            ))}
          </ul>
        </section>
      ))}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div ref={end}>
        {loading && <p className="muted">Chargement…</p>}
        {!loading && (next !== null || error) && (next !== undefined || error) && (
          <button type="button" className="secondary" onClick={() => void load(next ?? null)}>
            {error ? 'Réessayer' : 'Afficher les écoutes plus anciennes'}
          </button>
        )}
      </div>
    </section>
  );
}
