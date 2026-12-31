import { Fragment } from 'react';
import { Link } from 'react-router';

import { ALBUM_KINDS } from '../artists/labels';
import { pagePath } from '../library/api';
import { formatPartialDate } from '../ui/format';
import type { Release } from './api';

const byDate = (a: Release, b: Release) =>
  a.date.localeCompare(b.date) || a.title.localeCompare(b.title);

/** In the time zone of the user, in the format of the releases. */
function today(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

export function Releases({ releases }: { releases: Release[] }) {
  const now = today();
  // An incomplete date is announced only when all of it is ahead.
  const announced = releases.filter(({ date }) => date > now).sort(byDate);
  const out = releases
    .filter(({ date }) => date <= now)
    .sort(byDate)
    .reverse();
  return (
    <>
      {releases.length === 0 && (
        <p>Aucune sortie depuis 90 jours ni annonce pour les groupes de votre bibliothèque.</p>
      )}
      <List title="À venir" releases={announced} />
      <List title="Sortis depuis moins de 90 jours" releases={out} />
    </>
  );
}

function List({ title, releases }: { title: string; releases: Release[] }) {
  if (releases.length === 0) return null;
  return (
    <>
      <h2>{title}</h2>
      <ul className="rows">
        {releases.map(({ id, title, kind, date, artists }) => (
          <li key={id}>
            <div>
              <strong>{title}</strong>
              <span>
                {artists.map((artist, index) => (
                  <Fragment key={artist.id}>
                    {index > 0 && ', '}
                    <Link to={pagePath('artist', artist.id)} className="touch">
                      {artist.name}
                    </Link>
                  </Fragment>
                ))}
              </span>
              <span className="muted small">
                {ALBUM_KINDS.find(([value]) => value === kind)?.[2]} · {formatPartialDate(date)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
