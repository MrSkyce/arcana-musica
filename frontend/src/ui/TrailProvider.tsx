import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router';

import { follow, startTrail, TrailContext } from './trail';

const SCROLL = 'scroll';

/** Remembers the screens that lead to this one, and where the user was on each. */
export function TrailProvider({ children }: { children: ReactNode }) {
  const { key, pathname, search } = useLocation();
  const how = useNavigationType();
  const place = { key, path: pathname + search };
  const [trail, setTrail] = useState(() => startTrail(place));
  // Before the screen is drawn: it starts from what it kept.
  const current = trail.steps[trail.at]?.key === key ? trail : follow(trail, place, how);
  if (current !== trail) setTrail(current);

  useEffect(() => {
    // The browser would do it too early, before the list is there.
    window.history.scrollRestoration = 'manual';
  }, []);

  const kept = current.steps[current.at]?.kept;
  useLayoutEffect(() => {
    if (!kept) return;
    window.scrollTo(0, (kept.get(SCROLL) as number | undefined) ?? 0);
    const save = () => {
      kept.set(SCROLL, window.scrollY);
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      window.removeEventListener('scroll', save);
    };
  }, [kept]);

  return <TrailContext value={current}>{children}</TrailContext>;
}
