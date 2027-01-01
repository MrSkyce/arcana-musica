import { useCallback } from 'react';
import { Link, useParams } from 'react-router';

import { useApi } from '../api/ApiContext';
import { Tracks } from '../artists/Tracks';
import { ArtistLinks } from '../listens/ArtistLinks';
import { WrongAlbum } from '../listens/WrongAlbum';
import { BackLink } from '../ui/BackLink';
import { count, formatShortDay } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useScreenName } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import { fetchItem, isLocal, type Item, type TrackItem } from './api';
import { Editor } from './Editor';
import { Heart } from './Heart';
import { Lineup, TrackAlbums } from './TrackContext';
import { usePersonal } from './usePersonal';

/** An album or a track of the library. Bands have their own page. */
export function ElementPage({ kind }: { kind: 'album' | 'track' }) {
  const { id = '' } = useParams();
  return <LoadedElement key={id} kind={kind} id={id} />;
}

function LoadedElement({ kind, id }: { kind: 'album' | 'track'; id: string }) {
  const api = useApi();
  const load = useCallback(() => fetchItem(api, kind, id), [api, kind, id]);
  const { data: item, error, reload } = useLoad(load);
  useScreenName(item?.name);
  return (
    <section>
      <BackLink section="/bibliotheque" />
      {error && <LoadError message={error} onRetry={reload} />}
      {item ? (
        <Details item={item} onListened={reload} />
      ) : (
        !error && <p className="muted">Chargement…</p>
      )}
    </section>
  );
}

function Details({ item, onListened }: { item: Item; onListened: () => void }) {
  const editing = usePersonal(item, item);
  const { personal, busy, change } = editing;
  const loved = personal.status === 'loved';
  return (
    <>
      <div className="title">
        <h1>{item.name}</h1>
        {item.kind === 'track' && (
          <Heart
            title={item.name}
            loved={loved}
            disabled={busy}
            onToggle={() => {
              void change({ status: loved ? null : 'loved' });
            }}
          />
        )}
      </div>
      <ArtistLinks artists={item.artists} />
      {isTrack(item) && <TrackAlbums track={item} />}
      <p className="muted">
        {item.listenCount > 0 ? count(item.listenCount, 'écoute') : 'Aucune écoute'}
        {item.latest !== null && `, la dernière le ${formatShortDay(item.latest)}`}
      </p>
      <Editor editing={editing} onListened={onListened} />
      {isTrack(item) && <Lineup lineup={item.lineup} />}
      {item.kind === 'album' && !isLocal(item.id) && (
        <>
          <h2>Morceaux</h2>
          <Tracks albumId={item.id} albumStatus={personal.status} artists={item.artists} />
          <WrongAlbum id={item.id} />
        </>
      )}
      {isLocal(item.id) && (
        <p>
          <Link to={`/bibliotheque/ajout?${attachment(item)}`}>Rattacher à un album connu</Link>
        </p>
      )}
    </>
  );
}

/** False while the API is older than the page, during a release. */
const isTrack = (item: Item): item is TrackItem => item.kind === 'track' && 'albums' in item;

const attachment = ({ id, name, artists }: Item) =>
  new URLSearchParams({
    rattacher: id,
    q: [...artists.map((artist) => artist.name), name].join(' '),
  }).toString();
