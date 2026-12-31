import { useCallback, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { formatNumber } from '../ui/format';
import { LoadError } from '../ui/LoadError';
import { useLoad } from '../ui/useLoad';
import { type Album, fetchTracks } from './api';
import { ALBUM_KINDS, duration } from './labels';

const byDate = (a: Album, b: Album) => (b.released ?? '').localeCompare(a.released ?? '');

export function Discography({ albums }: { albums: Album[] }) {
  return ALBUM_KINDS.map(([kind, label]) => {
    const shown = albums.filter((album) => album.kind === kind).sort(byDate);
    if (shown.length === 0) return null;
    return (
      <details key={kind} open={kind === 'album'}>
        <summary>
          {label} ({formatNumber(shown.length)})
        </summary>
        <ul className="albums">
          {shown.map((album) => (
            <AlbumRow key={album.mbid} album={album} />
          ))}
        </ul>
      </details>
    );
  });
}

function AlbumRow({ album }: { album: Album }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        className="album"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <Cover album={album} />
        <span>
          <strong>{album.title}</strong>
          {album.released && <span className="muted small">{album.released.slice(0, 4)}</span>}
        </span>
      </button>
      {open && <Tracks albumId={album.mbid} />}
    </li>
  );
}

function Cover({ album }: { album: Album }) {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return (
      <span className="cover" aria-hidden="true">
        {album.title}
      </span>
    );
  }
  return (
    <img
      className="cover"
      src={`https://coverartarchive.org/release-group/${album.mbid}/front-250`}
      alt=""
      loading="lazy"
      // Lets the service worker keep it.
      crossOrigin="anonymous"
      onError={() => {
        setMissing(true);
      }}
    />
  );
}

function Tracks({ albumId }: { albumId: string }) {
  const api = useApi();
  const load = useCallback(() => fetchTracks(api, albumId), [api, albumId]);
  const { data: tracks, error, reload } = useLoad(load);

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!tracks) return <p className="muted">Chargement des morceaux…</p>;
  if (tracks.length === 0) return <p className="muted">La liste des morceaux est inconnue.</p>;
  return (
    <ol className="tracks">
      {tracks.map((track) => (
        <li key={`${String(track.disc)}-${String(track.position)}`}>
          <span className="muted">{track.position}</span>
          <span>{track.title}</span>
          <span className="muted">{duration(track.milliseconds)}</span>
        </li>
      ))}
    </ol>
  );
}
