import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { formatDay, formatTime } from '../ui/format';
import { PencilIcon } from '../ui/icons';
import { correctionPath, fetchListens, type Listen } from './api';
import { ArtistLinks } from './ArtistLinks';
import { SyncPanel } from './SyncPanel';

const SOURCES: Record<string, string> = {
  listenbrainz: 'ListenBrainz',
  takeout: 'Google Takeout',
};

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
  const [listens, setListens] = useState<Listen[]>([]);
  // Undefined until the first page is loaded, null after the last one.
  const [next, setNext] = useState<string | null>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);

  const load = useCallback(
    async (before: string | null) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      setError(undefined);
      try {
        const page = await fetchListens(api, before);
        setListens((shown) => (before === null ? page.listens : [...shown, ...page.listens]));
        setNext(page.next);
      } catch (cause) {
        setError(errorMessage(cause));
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    [api],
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
    if (!next || error || !end.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void load(next);
      },
      { rootMargin: '400px' },
    );
    observer.observe(end.current);
    return () => {
      observer.disconnect();
    };
  }, [next, error, load]);

  return (
    <section>
      <h1>Écoutes</h1>
      <SyncPanel onFinished={reload} />
      <p>
        <Link to="/ecoutes/import">Importer un historique Google Takeout</Link>
      </p>
      <p>
        <Link to="/ecoutes/non-reconnues">Voir les écoutes non reconnues</Link>
      </p>

      {next === null && listens.length === 0 && (
        <p className="muted">
          Aucune écoute pour l’instant. Synchronisez ListenBrainz ou importez un historique.
        </p>
      )}
      {groupByDay(listens).map(([day, items]) => (
        <section key={day}>
          <h2>{day}</h2>
          <ul className="listens">
            {items.map((listen) => (
              <li key={listen.id}>
                <time dateTime={new Date(listen.listenedAt * 1000).toISOString()}>
                  {formatTime(listen.listenedAt)}
                </time>
                <div>
                  <strong>{listen.title}</strong>
                  {listen.artists.length > 0 ? (
                    <ArtistLinks artists={listen.artists} />
                  ) : (
                    <span>{listen.artist}</span>
                  )}
                  <span className="muted small">
                    {[
                      listen.album,
                      SOURCES[listen.source] ?? listen.source,
                      listen.recognition === 'unmatched' && 'Non reconnue',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <Link
                  className="icon-link"
                  to={correctionPath(listen.artist, listen.title)}
                  aria-label={`Corriger « ${listen.title} »`}
                >
                  <PencilIcon />
                </Link>
              </li>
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
