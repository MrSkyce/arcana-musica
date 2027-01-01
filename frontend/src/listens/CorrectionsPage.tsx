import { useCallback, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { BackLink } from '../ui/BackLink';
import { LoadError } from '../ui/LoadError';
import { useLoad } from '../ui/useLoad';
import { cancelCorrection, type Correction, fetchCorrections } from './api';

/** Everything that the user decided about what the sources say. Each choice can be undone. */
export function CorrectionsPage() {
  const api = useApi();
  const load = useCallback(() => fetchCorrections(api), [api]);
  const { data: corrections, error, reload, show } = useLoad(load);

  const list = (kind: Correction['kind'], title: string, explanation: string) => {
    const shown = corrections?.filter((correction) => correction.kind === kind) ?? [];
    if (shown.length === 0) return null;
    return (
      <>
        <h2>{title}</h2>
        <p className="muted">{explanation}</p>
        <ul className="rows">
          {shown.map((correction) => (
            <Row
              key={correction.albumId ?? `${correction.artist}|${correction.title ?? ''}`}
              correction={correction}
              onCancelled={() => {
                show(corrections?.filter((other) => other !== correction) ?? []);
              }}
            />
          ))}
        </ul>
      </>
    );
  };

  return (
    <section>
      <BackLink section="/ecoutes" />
      <h1>Corrections</h1>
      {!corrections && !error && <p className="muted">Chargement…</p>}
      {error && <LoadError message={error} onRetry={reload} />}
      {corrections?.length === 0 && (
        <p>
          Aucune correction pour l’instant. Les groupes, albums et morceaux que vous corrigez ou
          effacez apparaîtront ici.
        </p>
      )}
      {list(
        'artist',
        'Groupes corrigés',
        'Chaque choix vaut pour toutes les écoutes qui portent ce nom.',
      )}
      {list(
        'album',
        'Albums corrigés',
        'Annuler une correction rend à l’ancien album ses écoutes et ce que vous y aviez noté.',
      )}
      {list(
        'track',
        'Morceaux corrigés',
        'Annuler une correction rend aux écoutes ce que les sources avaient trouvé.',
      )}
      {list(
        'erased',
        'Morceaux effacés',
        'Leurs écoutes sont masquées, mais conservées : vous pouvez les rétablir.',
      )}
    </section>
  );
}

interface RowProps {
  correction: Correction;
  onCancelled: () => void;
}

function Row({ correction, onCancelled }: RowProps) {
  const api = useApi();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { title, artist, chosen } = correction;
  const name = title ?? artist;
  const by = chosen?.artists.map((credit) => credit.name).join(', ');
  const label = chosen ? `Annuler la correction de « ${name} »` : `Rétablir « ${name} »`;

  async function cancel() {
    setBusy(true);
    setError(undefined);
    try {
      await cancelCorrection(api, correction);
      onCancelled();
    } catch (cause) {
      setError(errorMessage(cause));
      setConfirming(false);
      setBusy(false);
    }
  }

  return (
    <li>
      <div>
        <strong>{name}</strong>
        {title && <span>{artist}</span>}
        <span className="muted small">
          {chosen ? `Remplacé par « ${chosen.name} »${by && `, de ${by}`}` : 'Effacé'}
        </span>
        {error && (
          <span role="alert" className="error">
            {error}
          </span>
        )}
      </div>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        aria-label={confirming ? undefined : label}
        onClick={() => {
          // Restoring loses nothing. A correction would have to be searched again.
          if (chosen && !confirming) setConfirming(true);
          else void cancel();
        }}
      >
        {chosen ? (confirming ? 'Confirmer ?' : 'Annuler') : 'Rétablir'}
      </button>
    </li>
  );
}
