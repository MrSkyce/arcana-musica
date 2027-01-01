import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';

import { partName } from '../artists/labels';
import type { Band, Part } from './api';
import type { Neighbour, Selection } from './model';

const bandPath = ({ id }: Band) => `/groupes/${encodeURIComponent(id)}`;

const describe = (part: Part) => (part.solo ? 'carrière solo' : partName(part)) || 'membre';

export function BandName({ band }: { band: Band }) {
  return (
    <>
      <Link className="touch" to={bandPath(band)}>
        {band.name}
      </Link>
      {band.side && <span className="muted small">Hors bibliothèque</span>}
    </>
  );
}

/** The bands linked to another one, with the musicians in common. */
export function Neighbours({ neighbours }: { neighbours: Neighbour[] }) {
  return (
    <ul className="links">
      {neighbours.map(({ band, link, musicians }) => (
        <li key={band.id}>
          <BandName band={band} />
          <span>
            {[...musicians.map(({ name }) => name), link.subgroup && 'sous-groupe']
              .filter(Boolean)
              .join(', ')}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Comes into view: on a phone, the graph fills the screen. */
function Title({ text }: { text: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  // Before the screen goes back to where the user left it.
  useLayoutEffect(() => {
    title.current?.scrollIntoView({ block: 'nearest' });
  }, [text]);
  return <h2 ref={title}>{text}</h2>;
}

export function Details({ selection }: { selection: Selection }) {
  const { band } = selection;
  if (selection.kind === 'band') {
    return (
      <section className="panel" aria-label={band.name}>
        <Title text={band.name} />
        <p>
          <Link to={bandPath(band)}>Ouvrir la fiche</Link>
        </p>
        {band.side && <p className="muted">Ce groupe n’est pas dans votre bibliothèque.</p>}
        {selection.neighbours.length === 0 && <p className="muted">Aucun lien affiché.</p>}
        <Neighbours neighbours={selection.neighbours} />
      </section>
    );
  }
  const { band: other, link, musicians } = selection.neighbour;
  return (
    <section className="panel" aria-label={`${band.name} et ${other.name}`}>
      <Title text={`${band.name} et ${other.name}`} />
      {link.subgroup && <p>L’un de ces groupes est issu de l’autre.</p>}
      <ul className="links">
        {musicians.map(({ name, here, there }, index) => (
          <li key={`${name}-${String(index)}`}>
            <strong>{name}</strong>
            <span>
              {band.name} : {describe(here)}
            </span>
            <span>
              {other.name} : {describe(there)}
            </span>
          </li>
        ))}
      </ul>
      <ul className="links">
        {[band, other].map((end) => (
          <li key={end.id}>
            <BandName band={end} />
          </li>
        ))}
      </ul>
    </section>
  );
}
