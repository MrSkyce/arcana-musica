import { useCallback, useEffect, useState } from 'react';

import { errorMessage } from '../api/client';

interface Loaded<T> {
  data?: T;
  error?: string;
}

/** Loads when the page opens, and again each time `load` changes. Pass a stable function. */
export function useLoad<T>(load: () => Promise<T>): Loaded<T> & { reload: () => void } {
  const [state, setState] = useState<Loaded<T>>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) setState({ data });
      },
      (error: unknown) => {
        if (active) setState((shown) => ({ ...shown, error: errorMessage(error) }));
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => {
    setState(({ data }) => (data === undefined ? {} : { data }));
    setAttempt((count) => count + 1);
  }, []);
  return { ...state, reload };
}
