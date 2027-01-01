import { useCallback, useState } from 'react';
import { useParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { Editor } from '../library/Editor';
import { formatMark } from '../library/labels';
import { usePersonal } from '../library/usePersonal';
import { BackLink } from '../ui/BackLink';
import { count } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useScreenName } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import { type Artist, fetchArtist, isRealName, refreshArtist } from './api';
import { Discography } from './Discography';
import { HeardTracks } from './HeardTracks';
import { countryName } from './labels';
import { Relations } from './Members';

export function ArtistPage() {
  const { id = '' } = useParams();
  // Starts afresh when a link leads to another artist.
  return <LoadedArtist key={id} id={id} />;
}

function LoadedArtist({ id }: { id: string }) {
  const api = useApi();
  const { data, error, reload } = useLoad(useCallback(() => fetchArtist(api, id), [api, id]));
  useScreenName(data?.name);
  return (
    <section>
      <BackLink section="/bibliotheque" />
      {error && <LoadError message={error} onRetry={reload} />}
      {data ? (
        <Details artist={data} onSaved={reload} />
      ) : (
        !error && <p className="muted">Chargement…</p>
      )}
    </section>
  );
}

function Details({ artist, onSaved }: { artist: Artist; onSaved: () => void }) {
  const editing = usePersonal(artist.personal, {
    name: artist.name,
    artists: [],
  });
  const { name, summary } = artist;
  const realNames = artist.relations.filter(isRealName).map((relation) => relation.name);
  const country = artist.country && countryName(artist.country);
  const facts = [country, ...artist.genres].filter(Boolean).join(' · ');
  const search = `https://music.youtube.com/search?${new URLSearchParams({ q: name }).toString()}`;
  return (
    <>
      <h1>{name}</h1>
      {facts && <p className="muted">{facts}</p>}
      {realNames.length > 0 && (
        <p>
          {realNames.length > 1 ? 'Vrais noms : ' : 'Vrai nom : '}
          {realNames.join(', ')}
        </p>
      )}
      {artist.pending && (
        <p role="status" className="panel">
          Les autres informations sont en cours de récupération. Revenez dans quelques heures.
        </p>
      )}
      {summary && (
        <p lang={summary.language}>
          {summary.text}{' '}
          <a className="touch" href={summary.url} target="_blank" rel="noreferrer" lang="fr">
            Lire sur Wikipédia{summary.language !== 'fr' && ' (en anglais)'}
          </a>
        </p>
      )}
      <p>
        <a href={search} target="_blank" rel="noreferrer">
          Chercher dans YouTube Music
        </a>
      </p>

      <Editor editing={editing} />
      {artist.average && (
        <p>
          Moyenne de ses albums et morceaux :{' '}
          <strong>{formatMark(artist.average.rating)} sur 5</strong> (
          {count(artist.average.count, 'note')})
        </p>
      )}

      <Relations relations={artist.relations} />

      {artist.albums.length > 0 && <h2>Discographie</h2>}
      <Discography artist={{ id: artist.id, name }} albums={artist.albums} onSaved={onSaved} />

      <HeardTracks total={artist.listenCount} heard={artist.heard} />

      {!artist.pending && <Refresh id={artist.id} />}
    </>
  );
}

function Refresh({ id }: { id: string }) {
  const api = useApi();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string>();

  async function refresh() {
    setState('sending');
    setError(undefined);
    try {
      await refreshArtist(api, id);
      setState('sent');
    } catch (cause) {
      setState('idle');
      setError(errorMessage(cause));
    }
  }

  if (state === 'sent') {
    return <p role="status">Actualisation demandée. Elle se fait en arrière-plan.</p>;
  }
  return (
    <>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p>
        {' '}
        <button
          type="button"
          className="secondary"
          disabled={state === 'sending'}
          onClick={() => void refresh()}
        >
          Actualiser les informations
        </button>
      </p>
    </>
  );
}
