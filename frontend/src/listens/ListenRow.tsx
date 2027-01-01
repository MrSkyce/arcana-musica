import { useState } from 'react';
import { Link } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { pagePath, saveChanges } from '../library/api';
import { Heart } from '../library/Heart';
import { formatTime } from '../ui/format';
import { BinIcon, PencilIcon } from '../ui/icons';
import { correctionPath, deleteListen, type Listen } from './api';
import { ArtistLinks } from './ArtistLinks';

const SOURCES: Record<string, string> = {
  listenbrainz: 'ListenBrainz',
  takeout: 'Google Takeout',
  cd: 'Album écouté en CD',
  vinyl: 'Album écouté en vinyle',
  file: 'Album écouté en fichier',
};

interface Props {
  listen: Listen;
  onLoved: (trackId: string, loved: boolean) => void;
  onDeleted: (id: string) => void;
}

export function ListenRow({ listen, onLoved, onDeleted }: Props) {
  const api = useApi();
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const { title, artists, trackId, albumId, loved } = listen;
  const page = trackId ? pagePath('track', trackId) : albumId && pagePath('album', albumId);

  async function toggle(id: string) {
    setError(undefined);
    onLoved(id, !loved);
    try {
      const status = loved ? null : 'loved';
      await saveChanges(api, { kind: 'track', id }, { name: title, artists }, { status });
    } catch (cause) {
      onLoved(id, loved);
      setError(`Modification non enregistrée. ${errorMessage(cause)}`);
    }
  }

  async function remove() {
    setError(undefined);
    try {
      await deleteListen(api, listen.id);
      onDeleted(listen.id);
    } catch (cause) {
      setConfirming(false);
      setError(errorMessage(cause));
    }
  }

  return (
    <li>
      <time dateTime={new Date(listen.listenedAt * 1000).toISOString()}>
        {formatTime(listen.listenedAt)}
      </time>
      <div>
        {page ? (
          <Link className="touch name" to={page}>
            {title}
          </Link>
        ) : (
          <strong>{title}</strong>
        )}
        {artists.length > 0 ? <ArtistLinks artists={artists} /> : <span>{listen.artist}</span>}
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
      <div className="row-actions">
        {trackId && <Heart title={title} loved={loved} onToggle={() => void toggle(trackId)} />}
        {!albumId && (
          <Link
            className="icon-link"
            to={correctionPath(listen.artist, title, listen.foundAlbumId)}
            aria-label={`Corriger « ${title} »`}
          >
            <PencilIcon />
          </Link>
        )}
        {albumId && !confirming && (
          <button
            type="button"
            className="icon-link"
            aria-label={`Supprimer l’écoute de « ${title} »`}
            onClick={() => {
              setConfirming(true);
            }}
          >
            <BinIcon />
          </button>
        )}
        {albumId && confirming && (
          <button type="button" className="secondary" onClick={() => void remove()}>
            Supprimer ?
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </li>
  );
}
