import { type ChangeEvent, useMemo, useState } from 'react';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { BackLink } from '../ui/BackLink';
import { count, formatShortDay } from '../ui/format';
import { useUnsaved } from '../update/busy';
import { parseTakeout, TakeoutError, type TakeoutErrorKind, type TakeoutHistory } from './parse';

const BATCH_SIZE = 200;

const FILE_ERRORS: Record<TakeoutErrorKind, string> = {
  html: 'Ce fichier est au format HTML. Dans Google Takeout, ouvrez « Plusieurs formats » pour YouTube et choisissez JSON pour l’historique, puis demandez un nouvel export.',
  unreadable: 'Ce fichier est incomplet ou abîmé. Téléchargez de nouveau l’export, puis réessayez.',
  'not-a-history':
    'Ce fichier n’est pas un historique de lecture. Choisissez « watch-history.json ».',
  'no-music': 'Ce fichier ne contient aucune écoute YouTube Music.',
};

type Progress = {
  sent: number;
  added: number;
  ignored: number;
  state: 'sending' | 'failed' | 'done';
};

export function ImportPage() {
  const api = useApi();
  const [history, setHistory] = useState<TakeoutHistory>();
  const [withSkipped, setWithSkipped] = useState(false);
  const [progress, setProgress] = useState<Progress>();
  const [error, setError] = useState<string>();
  useUnsaved(history !== undefined && progress?.state !== 'done');

  const listens = useMemo(() => {
    if (!history) return [];
    if (!withSkipped) return history.listens;
    return [...history.listens, ...history.skipped].sort((a, b) => a.listenedAt - b.listenedAt);
  }, [history, withSkipped]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const [file] = event.target.files ?? [];
    if (!file) return;
    reset();
    try {
      setHistory(parseTakeout(await file.text()));
    } catch (cause) {
      setError(FILE_ERRORS[cause instanceof TakeoutError ? cause.kind : 'unreadable']);
    }
  }

  function reset() {
    setHistory(undefined);
    setWithSkipped(false);
    setProgress(undefined);
    setError(undefined);
  }

  async function send() {
    setError(undefined);
    // After a failure, starts again with the batch that did not go through.
    let { sent, added, ignored } = progress ?? { sent: 0, added: 0, ignored: 0 };
    try {
      while (sent < listens.length) {
        setProgress({ sent, added, ignored, state: 'sending' });
        const batch = listens.slice(sent, sent + BATCH_SIZE);
        const result = (await api.post('/api/imports/takeout', { listens: batch })) as {
          added: number;
          ignored: number;
        };
        sent += batch.length;
        added += result.added;
        ignored += result.ignored;
      }
      setProgress({ sent, added, ignored, state: 'done' });
      // Starts the search for the bands now. If it fails, the hourly job will do it.
      await api.post('/api/sync').catch(() => undefined);
    } catch (cause) {
      setProgress({ sent, added, ignored, state: 'failed' });
      setError(errorMessage(cause));
    }
  }

  const first = listens[0];
  const last = listens.at(-1);

  return (
    <section>
      <BackLink section="/ecoutes" />
      <h1>Importer un historique</h1>

      {!history && (
        <>
          <p>
            Choisissez le fichier « watch-history.json » de votre export Google Takeout. Il est lu
            sur cet appareil : seules vos écoutes YouTube Music sont envoyées, jamais vos vidéos.
          </p>
          <label className="file">
            Choisir un fichier
            <input
              type="file"
              accept=".json,.html,application/json,text/html"
              onChange={(event) => void choose(event)}
            />
          </label>
        </>
      )}

      {history && !progress && (
        <>
          <p>
            <strong>{count(listens.length, 'écoute')}</strong> à importer
            {first &&
              last &&
              `, du ${formatShortDay(first.listenedAt)} au ${formatShortDay(last.listenedAt)}`}
            .
          </p>
          {history.skipped.length > 0 && (
            <label className="choice">
              <input
                type="checkbox"
                checked={withSkipped}
                onChange={(event) => {
                  setWithSkipped(event.target.checked);
                }}
              />
              Inclure {count(history.skipped.length, 'morceau passé', 'morceaux passés')} en moins
              de 30 secondes
            </label>
          )}
          {history.incomplete > 0 && (
            <p className="muted">
              {count(history.incomplete, 'entrée écartée', 'entrées écartées')} : l’artiste ou le
              titre manque.
            </p>
          )}
          <div className="actions">
            <button type="button" disabled={listens.length === 0} onClick={() => void send()}>
              Importer
            </button>
            <button type="button" className="secondary" onClick={reset}>
              Annuler
            </button>
          </div>
        </>
      )}

      {progress && progress.state !== 'done' && (
        <>
          <progress value={progress.sent} max={listens.length} aria-label="Import des écoutes" />
          <p role="status">
            {count(progress.sent, 'écoute envoyée', 'écoutes envoyées')} sur {listens.length}.
            {progress.state === 'sending' && ' Gardez cette page ouverte.'}
          </p>
          {progress.state === 'failed' && (
            <button type="button" onClick={() => void send()}>
              Reprendre
            </button>
          )}
        </>
      )}

      {progress?.state === 'done' && (
        <>
          <p role="status">
            Import terminé : {count(progress.added, 'écoute ajoutée', 'écoutes ajoutées')},{' '}
            {count(progress.ignored, 'ignorée', 'ignorées')}.
            {progress.ignored > 0 && ' Une écoute déjà présente ou effacée est ignorée.'}
          </p>
          {progress.added > 0 && (
            <p className="muted">
              Les groupes et les albums sont recherchés en arrière-plan. Cela peut prendre quelques
              heures.
            </p>
          )}
          <button type="button" className="secondary" onClick={reset}>
            Importer un autre fichier
          </button>
        </>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
