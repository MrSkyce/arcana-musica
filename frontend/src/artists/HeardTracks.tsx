import { Link } from 'react-router';

import { pagePath } from '../library/api';
import { count, formatShortDay } from '../ui/format';
import { useKept } from '../ui/trail';
import type { Heard } from './api';

const SHOWN_FIRST = 10;

/** What was heard of a band, each track once. */
export function HeardTracks({ total, heard }: { total: number; heard: Heard[] }) {
  const [all, setAll] = useKept('all-heard', false);
  const hidden = all ? 0 : Math.max(0, heard.length - SHOWN_FIRST);
  return (
    <>
      <h2>{total > 0 ? count(total, 'écoute') : 'Aucune écoute'}</h2>
      <ul className="rows">
        {heard.slice(0, heard.length - hidden).map(({ kind, id, name, listenCount, latest }) => (
          <li key={`${kind}-${id ?? name}`}>
            <div>
              {id ? (
                <Link className="touch" to={pagePath(kind, id)}>
                  {name}
                </Link>
              ) : (
                <strong>{name}</strong>
              )}
              <span className="muted small">
                {kind === 'album' && 'Album entier · '}
                {count(listenCount, 'écoute')}
                {listenCount > 1 ? ', la dernière le ' : ' le '}
                {formatShortDay(latest)}
                {!id && ' · Non reconnu'}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setAll(true);
            }}
          >
            Afficher {count(hidden, 'morceau restant', 'morceaux restants')}
          </button>
        </p>
      )}
    </>
  );
}
