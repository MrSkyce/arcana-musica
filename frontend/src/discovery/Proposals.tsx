import { useState } from 'react';
import { Link } from 'react-router';

import { useApi } from '../api/ApiContext';
import { errorMessage } from '../api/client';
import { pagePath, saveChanges } from '../library/api';
import { formatNumber } from '../ui/format';
import { useKept } from '../ui/trail';
import { dismiss, type Proposal } from './api';

const MAX_REASONS = 3;

interface Done {
  proposal: Proposal;
  action: 'added' | 'dismissed';
}

export function Proposals({ proposals }: { proposals: Proposal[] }) {
  const api = useApi();
  const [gone, setGone] = useKept<string[]>('gone', []);
  const [done, setDone] = useKept<Done | undefined>('done', undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const shown = proposals.filter(({ id }) => !gone.includes(id));

  async function attempt(action: () => Promise<unknown>, after: () => void) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      after();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function leave(proposal: Proposal, action: Done['action']) {
    const { id, name } = proposal;
    const save = () =>
      action === 'added'
        ? saveChanges(api, { kind: 'artist', id }, { name, artists: [] }, { added: true })
        : dismiss(api, proposal, true);
    void attempt(save, () => {
      setGone((ids) => [...ids, id]);
      setDone({ proposal, action });
    });
  }

  function takeBack(proposal: Proposal) {
    void attempt(
      () => dismiss(api, proposal, false),
      () => {
        setGone((ids) => ids.filter((id) => id !== proposal.id));
        setDone(undefined);
      },
    );
  }

  return (
    <>
      <div role="status" className={done && 'notice'}>
        {done?.action === 'added' && (
          <Link to={pagePath('artist', done.proposal.id)} className="touch">
            « {done.proposal.name} » est dans votre bibliothèque, à découvrir.
          </Link>
        )}
        {done?.action === 'dismissed' && (
          <>
            <span>« {done.proposal.name} » ne sera plus proposé.</span>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                takeBack(done.proposal);
              }}
            >
              Annuler
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {shown.length === 0 && <p>Aucun groupe à vous proposer pour l’instant.</p>}
      <ul className="rows proposals">
        {shown.map((proposal) => (
          <li key={proposal.id}>
            <div>
              <Link to={pagePath('artist', proposal.id)} className="touch name">
                {proposal.name}
              </Link>
              <span className="muted small">Proche de {reasons(proposal)}</span>
            </div>
            <div className="actions">
              <button
                type="button"
                disabled={busy}
                aria-label={`Ajouter « ${proposal.name} »`}
                onClick={() => {
                  leave(proposal, 'added');
                }}
              >
                Ajouter
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                aria-label={`Écarter « ${proposal.name} »`}
                onClick={() => {
                  leave(proposal, 'dismissed');
                }}
              >
                Écarter
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function reasons({ because }: Proposal): string {
  // Never "and 1 other": its name takes as much room.
  const hidden = because.length > MAX_REASONS + 1 ? because.length - MAX_REASONS : 0;
  const names = because.slice(0, because.length - hidden).map(({ name }) => name);
  if (hidden) return `${names.join(', ')} et ${formatNumber(hidden)} autres`;
  const last = names.pop() ?? '';
  return names.length > 0 ? `${names.join(', ')} et ${last}` : last;
}
