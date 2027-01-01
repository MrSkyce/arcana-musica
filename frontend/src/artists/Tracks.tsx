import { useCallback } from 'react';

import { useApi } from '../api/ApiContext';
import type { Status } from '../library/api';
import { Editor } from '../library/Editor';
import { Heart } from '../library/Heart';
import { usePersonal } from '../library/usePersonal';
import type { Credit } from '../listens/api';
import { LoadError } from '../ui/LoadError';
import { useKept } from '../ui/trail';
import { useLoad } from '../ui/useLoad';
import { fetchTracks, type Track } from './api';
import { duration } from './labels';

interface Props {
  albumId: string;
  /** Chosen by the user: the tracks follow it at once. */
  albumStatus: Status | null;
  artists: Credit[];
  onSaved?: () => void;
}

export function Tracks({ albumId, albumStatus, artists, onSaved }: Props) {
  const api = useApi();
  const load = useCallback(() => fetchTracks(api, albumId), [api, albumId]);
  const { data: tracks, error, reload } = useLoad(load, `tracks-${albumId}`);
  const albumListened = albumStatus === 'listened' || albumStatus === 'loved';

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!tracks) return <p className="muted">Chargement des morceaux…</p>;
  if (tracks.length === 0) return <p className="muted">La liste des morceaux est inconnue.</p>;
  return (
    <ol className="tracks">
      {tracks.map((track) => (
        <TrackRow
          key={`${String(track.disc)}-${String(track.position)}`}
          track={track}
          albumListened={albumListened}
          artists={artists}
          onSaved={onSaved}
        />
      ))}
    </ol>
  );
}

interface RowProps {
  track: Track;
  albumListened: boolean;
  artists: Credit[];
  onSaved?: () => void;
}

function TrackRow({ track, albumListened, artists, onSaved }: RowProps) {
  const [open, setOpen] = useKept(`track-${track.mbid}`, false);
  // Another album may hold the same track.
  const initial = {
    ...track.personal,
    albumListened: albumListened || track.personal.albumListened,
  };
  const editing = usePersonal(initial, { name: track.title, artists }, onSaved);
  const { personal, busy, error, change } = editing;
  const loved = personal.status === 'loved';
  return (
    <li>
      <span className="muted">{track.position}</span>
      <button
        type="button"
        className="plain"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {track.title}
      </button>
      <span className="muted">{duration(track.milliseconds)}</span>
      <Heart
        title={track.title}
        loved={loved}
        disabled={busy}
        onToggle={() => {
          void change({ status: loved ? null : 'loved' });
        }}
      />
      {open && <Editor editing={editing} />}
      {!open && error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </li>
  );
}
