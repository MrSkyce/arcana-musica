import { useCallback, useEffect, useState } from 'react';

import { errorMessage } from '../api/client';
import { useKept } from './trail';

interface Loaded<T> {
  data?: T;
  error?: string;
}

/**
 * Loads when the page opens, and again each time `load` changes. Pass a stable function.
 *
 * Back on a screen, shows at once what it showed, then loads again. `name` tells apart
 * the loads of one screen.
 */
export function useLoad<T>(
  load: () => Promise<T>,
  name = 'page',
): Loaded<T> & { reload: () => void; show: (data: T) => void } {
  const [data, setData] = useKept<T | undefined>(`data-${name}`, undefined);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    load().then(
      (loaded) => {
        if (!active) return;
        // Nothing is drawn again when nothing has changed.
        setData((shown) => (JSON.stringify(shown) === JSON.stringify(loaded) ? shown : loaded));
        setError(undefined);
      },
      (cause: unknown) => {
        if (active) setError(errorMessage(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt, setData]);

  const reload = useCallback(() => {
    setError(undefined);
    setAttempt((count) => count + 1);
  }, []);
  // `show` replaces what was loaded, after a change that is already saved.
  return { data, error, reload, show: setData };
}
