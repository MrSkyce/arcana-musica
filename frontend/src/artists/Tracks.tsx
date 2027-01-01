import { useCallback } from 'react';

import { useApi } from '../api/ApiContext';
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
  artists: Credit[];
  onSaved?: () => void;
}

export function Tracks({ albumId, artists, onSaved }: Props) {
  const api = useApi();
  const load = useCallback(() => fetchTracks(api, albumId), [api, albumId]);
  const { data: tracks, error, reload } = useLoad(load, `tracks-${albumId}`);

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!tracks) return <p className="muted">Chargement des morceaux…</p>;
  if (tracks.length === 0) return <p className="muted">La liste des morceaux est inconnue.</p>;
  return (
    <ol className="tracks">
      {tracks.map((track) => (
        <TrackRow
          key={`${String(track.disc)}-${String(track.position)}`}
          track={track}
          artists={artists}
          onSaved={onSaved}
        />
      ))}
    </ol>
  );
}

interface RowProps {
  track: Track;
  artists: Credit[];
  onSaved?: () => void;
}

function TrackRow({ track, artists, onSaved }: RowProps) {
  const [open, setOpen] = useKept(`track-${track.mbid}`, false);
  const editing = usePersonal(track.personal, { name: track.title, artists }, onSaved);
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
