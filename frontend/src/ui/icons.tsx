import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

export const HistoryIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </Icon>
);

export const LibraryIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M12 6a6 6 0 0 1 6 6" />
  </Icon>
);

export const ConstellationIcon = () => (
  <Icon>
    <path d="M6 17 10 7l8 3-4 8z" />
    <circle cx="6" cy="17" r="2" />
    <circle cx="10" cy="7" r="2" />
    <circle cx="18" cy="10" r="2" />
    <circle cx="14" cy="18" r="2" />
  </Icon>
);

export const DiscoveryIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.5 8.5-2 5-5 2 2-5z" />
  </Icon>
);

export const PencilIcon = () => (
  <Icon>
    <path d="m4 20 1-4L16 5l3 3L8 19z" />
  </Icon>
);
