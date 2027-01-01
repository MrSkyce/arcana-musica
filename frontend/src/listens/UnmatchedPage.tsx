import { useCallback, useState } from 'react';
import { Link } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { BackLink } from '../ui/BackLink';
import { count } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { searchFor } from '../ui/search';
import { useKept } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import {
  cancelCorrection,
  correctionPath,
  eraseTrack,
  fetchUnmatched,
  type UnmatchedTrack,
} from './api';

export function UnmatchedPage() {
  const api = useApi();
  const load = useCallback(() => fetchUnmatched(api), [api]);
  const { data: tracks, error, reload, show } = useLoad(load);

  return (
    <section>
      <BackLink section="/ecoutes" />
      <h1>Écoutes non reconnues</h1>
      {!tracks && !error && <p className="muted">Chargement…</p>}
      {error && <LoadError message={error} onRetry={reload} />}
      {tracks && <Tracks tracks={tracks} onChange={show} />}
    </section>
  );
}

interface Props {
  tracks: UnmatchedTrack[];
  onChange: (tracks: UnmatchedTrack[]) => void;
}

function Tracks({ tracks, onChange }: Props) {
  const api = useApi();
  const [erased, setErased] = useState<{ track: UnmatchedTrack; before: UnmatchedTrack[] }>();
  const [words, setWords] = useKept('words', '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const isNamed = searchFor(words);
  const shown = tracks.filter(({ title, artist }) => isNamed(title, artist));

  async function attempt(action: () => Promise<void>, after: () => void) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      after();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function erase(track: UnmatchedTrack) {
    void attempt(
      () => eraseTrack(api, track),
      () => {
        setErased({ track, before: tracks });
        onChange(tracks.filter((other) => other !== track));
      },
    );
  }

  function takeBack({ track, before }: { track: UnmatchedTrack; before: UnmatchedTrack[] }) {
    void attempt(
      () => cancelCorrection(api, { kind: 'erased', albumId: null, ...track }),
      () => {
        setErased(undefined);
        onChange(before);
      },
    );
  }

  return (
    <>
      <div role="status" className={erased && 'notice'}>
        {erased && (
          <>
            <span>
              « {erased.track.title} » est effacé, avec {count(erased.track.listenCount, 'écoute')}.
            </span>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                takeBack(erased);
              }}
            >
              Annuler
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {tracks.length === 0 ? (
        <p>Toutes les écoutes recherchées ont été reconnues ou effacées.</p>
      ) : (
        <p>
          {count(tracks.length, 'morceau introuvable', 'morceaux introuvables')} dans les sources.
          Corriger ou effacer un morceau vaut pour toutes ses écoutes, passées et à venir. Quand le
          nom du groupe est en cause, «&nbsp;Corriger&nbsp;» permet de le choisir pour tous ses
          morceaux.
        </p>
      )}
      {tracks.length > 0 && (
        <div role="search" className="filters">
          <label>
            Rechercher
            <input
              type="search"
              value={words}
              onChange={({ target }) => {
                setWords(target.value);
              }}
            />
          </label>
        </div>
      )}
      {words.trim() && tracks.length > 0 && (
        <p role="status">
          {shown.length > 0 ? count(shown.length, 'résultat') : 'Aucun morceau ne correspond.'}
        </p>
      )}
      <ul className="rows unmatched">
        {shown.map((track) => {
          const { artist, title, listenCount } = track;
          return (
            <li key={`${artist}|${title}`}>
              <div>
                <strong>{title}</strong>
                <span>{artist}</span>
                <span className="muted small">{count(listenCount, 'écoute')}</span>
              </div>
              <div className="actions">
                <Link
                  className="touch"
                  to={correctionPath(artist, title)}
                  aria-label={`Corriger « ${title} »`}
                >
                  Corriger
                </Link>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  aria-label={`Effacer « ${title} »`}
                  onClick={() => {
                    erase(track);
                  }}
                >
                  Effacer
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
