import type { ReactNode } from 'react';

import { useKept } from './trail';

interface Props {
  /** Unique on the screen. */
  name: string;
  summary: ReactNode;
  open?: boolean;
  children: ReactNode;
}

/** Found again open or closed, as it was left. */
export function KeptDetails({ name, summary, open: initial = false, children }: Props) {
  const [open, setOpen] = useKept(`open-${name}`, initial);
  return (
    <details
      open={open}
      onToggle={({ currentTarget }) => {
        setOpen(currentTarget.open);
      }}
    >
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
