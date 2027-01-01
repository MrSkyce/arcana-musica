import { useState } from 'react';

import { Editor } from '../library/Editor';
import { usePersonal } from '../library/usePersonal';
import type { Credit } from '../listens/api';
import { WrongAlbum } from '../listens/WrongAlbum';
import { formatNumber } from '../ui/format';
import { KeptDetails } from '../ui/KeptDetails';
import { useKept } from '../ui/trail';
import type { Album } from './api';
import { ALBUM_KINDS } from './labels';
import { Tracks } from './Tracks';

const byDate = (a: Album, b: Album) => (b.released ?? '').localeCompare(a.released ?? '');

interface Props {
  artist: Credit;
  albums: Album[];
  onSaved: () => void;
}

export function Discography({ artist, albums, onSaved }: Props) {
  return ALBUM_KINDS.map(([kind, label]) => {
    const shown = albums.filter((album) => album.kind === kind).sort(byDate);
    if (shown.length === 0) return null;
    return (
      <KeptDetails
        key={kind}
        name={kind}
        open={kind === 'album'}
        summary={`${label} (${formatNumber(shown.length)})`}
      >
        <ul className="albums">
          {shown.map((album) => (
            <AlbumRow key={album.mbid} album={album} artist={artist} onSaved={onSaved} />
          ))}
        </ul>
      </KeptDetails>
    );
  });
}

interface RowProps {
  artist: Credit;
  album: Album;
  onSaved: () => void;
}

function AlbumRow({ album, artist, onSaved }: RowProps) {
  const [open, setOpen] = useKept(`album-${album.mbid}`, false);
  const named = { name: album.title, artists: [artist] };
  const editing = usePersonal(album.personal, named, onSaved);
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
      {open && (
        <>
          <Editor editing={editing} onListened={onSaved} />
          <Tracks
            albumId={album.mbid}
            albumStatus={editing.personal.status}
            artists={[artist]}
            onSaved={onSaved}
          />
          {album.personal.listenCount > 0 && <WrongAlbum id={album.mbid} />}
        </>
      )}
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
