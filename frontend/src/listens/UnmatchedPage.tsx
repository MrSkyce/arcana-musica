import { useCallback } from 'react';
import { Link } from 'react-router';

import { useApi } from '../api/ApiContext';
import { BackLink } from '../ui/BackLink';
import { count } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useLoad } from '../ui/useLoad';
import { correctionPath, fetchUnmatched } from './api';

export function UnmatchedPage() {
  const api = useApi();
  const { data: tracks, error, reload } = useLoad(useCallback(() => fetchUnmatched(api), [api]));

  return (
    <section>
      <BackLink section="/ecoutes" />
      <h1>Écoutes non reconnues</h1>
      {!tracks && !error && <p className="muted">Chargement…</p>}
      {error && <LoadError message={error} onRetry={reload} />}
      {tracks?.length === 0 && <p>Toutes les écoutes recherchées ont été reconnues.</p>}
      {tracks && tracks.length > 0 && (
        <>
          <p>
            {count(tracks.length, 'morceau introuvable', 'morceaux introuvables')} dans les sources.
            Une correction vaut pour toutes les écoutes du même morceau.
          </p>
          <ul className="rows">
            {tracks.map(({ artist, title, listenCount }) => (
              <li key={`${artist}|${title}`}>
                <div>
                  <strong>{title}</strong>
                  <span>{artist}</span>
                  <span className="muted small">{count(listenCount, 'écoute')}</span>
                </div>
                <Link
                  className="touch"
                  to={correctionPath(artist, title)}
                  aria-label={`Corriger « ${title} »`}
                >
                  Corriger
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
