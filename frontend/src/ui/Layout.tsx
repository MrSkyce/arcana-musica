import { NavLink, Outlet } from 'react-router';

import { ConstellationIcon, DiscoveryIcon, HistoryIcon, LibraryIcon } from './icons';
import { Menu } from './Menu';
import { useStep } from './trail';
import { useOnline } from './useOnline';

const SECTIONS = [
  { to: '/ecoutes', label: 'Écoutes', Icon: HistoryIcon },
  { to: '/bibliotheque', label: 'Bibliothèque', Icon: LibraryIcon },
  { to: '/constellation', label: 'Constellation', Icon: ConstellationIcon },
  { to: '/decouverte', label: 'Découverte', Icon: DiscoveryIcon },
];

export function Layout({ onSignOut }: { onSignOut: () => void }) {
  const online = useOnline();
  const step = useStep();

  return (
    <div className="layout">
      <header className="top-bar">
        <span className="brand">Arcana Musica</span>
        <Menu onSignOut={onSignOut} />
      </header>
      <div role="status">
        {!online && <p className="banner">Pas de réseau : vos données ne sont pas disponibles.</p>}
      </div>
      <main>
        {/* Each opening of a screen is a new one, with what it keeps. */}
        <Outlet key={step.id} />
      </main>
      <nav className="tab-bar" aria-label="Navigation principale">
        {SECTIONS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to}>
            <Icon />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
