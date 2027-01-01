import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';

import { formatMoment } from './format';
import { MenuIcon } from './icons';
import { Updates } from './Updates';

const RELEASED = Date.parse(__RELEASED__) / 1000;

const LINKS = [
  ['/ecoutes/non-reconnues', 'Voir les écoutes non reconnues'],
  ['/ecoutes/corrections', 'Voir les corrections'],
  ['/bibliotheque/genres', 'Ranger les genres'],
  ['/ecoutes/import', 'Importer un historique Google Takeout'],
] as const;

/** The actions that do not depend on the page. */
export function Menu({ onSignOut }: { onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
      // The browser moves the focus after this event: it is taken back once it has done so,
      // unless the user touched something that keeps it, such as a field.
      const restore = () => {
        if (document.activeElement === document.body) button.current?.focus();
      };
      document.addEventListener('click', restore, { once: true });
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="menu">
      <button
        ref={button}
        type="button"
        className="icon-link"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="general-actions"
        onClick={() => {
          setOpen(!open);
        }}
      >
        <MenuIcon />
      </button>
      <div id="general-actions" hidden={!open}>
        <ul>
          {LINKS.map(([path, label]) => (
            <li key={path}>
              <Link
                to={path}
                onClick={() => {
                  setOpen(false);
                }}
              >
                {label}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" className="plain" onClick={onSignOut}>
              Se déconnecter
            </button>
          </li>
        </ul>
        <div className="about">
          <p>
            Version {__VERSION__} du {formatMoment(RELEASED)}
          </p>
          <Updates open={open} />
        </div>
      </div>
    </div>
  );
}
