import { useCallback, useEffect, useRef, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { formatMoment } from '../ui/format';
import { useKept } from '../ui/trail';
import { fetchSyncStatus, startSync, type SyncStatus } from './api';

const POLL_MILLISECONDS = 3000;

const REASONS: Record<string, string> = {
  unavailable: 'ListenBrainz ne répond pas.',
  rate_limited: 'ListenBrainz a reçu trop de demandes.',
  unauthorized: 'ListenBrainz refuse le jeton d’accès. Il faut le remplacer.',
  not_found: 'ListenBrainz ne trouve pas ce compte.',
  unexpected_response: 'ListenBrainz a envoyé une réponse inattendue.',
};

function describe({ running, succeededAt, historyComplete }: SyncStatus): string {
  if (running) return 'Synchronisation en cours…';
  if (succeededAt === null) return 'Aucune synchronisation pour l’instant.';
  const last = `Dernière synchronisation : ${formatMoment(succeededAt)}.`;
  return historyComplete ? last : `${last} La reprise de l’historique continue.`;
}

export function SyncPanel({ onFinished }: { onFinished: () => void }) {
  const api = useApi();
  const [status, setStatus] = useKept<SyncStatus | undefined>('sync', undefined);
  const [requested, setRequested] = useState(false);
  const [failure, setFailure] = useState<string>();
  const wasRunning = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchSyncStatus(api);
      setStatus(next);
      setFailure(undefined);
      if (wasRunning.current && !next.running) onFinished();
      wasRunning.current = next.running;
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }, [api, onFinished, setStatus]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    return () => {
      clearTimeout(first);
    };
  }, [refresh]);

  const running = requested || status?.running === true;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setRequested(false);
      void refresh();
    }, POLL_MILLISECONDS);
    return () => {
      clearInterval(timer);
    };
  }, [running, refresh]);

  async function synchronize() {
    setRequested(true);
    // The job starts a moment later: its end must be noticed even if it is quick.
    wasRunning.current = true;
    try {
      await startSync(api);
    } catch (error) {
      setRequested(false);
      wasRunning.current = false;
      setFailure(errorMessage(error));
    }
  }

  const error = status?.error
    ? `La dernière synchronisation a échoué. ${REASONS[status.error] ?? 'Une erreur interne est survenue.'}`
    : undefined;

  return (
    <div className="panel">
      <p role="status">{status && describe({ ...status, running })}</p>
      {(failure ?? (!running && error)) && (
        <p role="alert" className="error">
          {failure ?? error}
        </p>
      )}
      <button type="button" disabled={running} onClick={() => void synchronize()}>
        Synchroniser
      </button>
    </div>
  );
}
