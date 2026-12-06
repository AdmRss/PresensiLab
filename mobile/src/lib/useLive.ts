import { useEffect, useState } from 'react';

// Firestore listener state for one key. Each subscription matches a rule in firestore.rules;
// listeners detach on unmount or when the key changes.
export type Live<T> = { data: T; loading: boolean; error: boolean };

type Subscribe<T> = (next: (data: T) => void, fail: () => void) => () => void;

// State is tagged with the key it belongs to, so a changed key reads as "loading" without
// resetting state inside the effect.
export function useLive<T>(key: string | null, empty: T, subscribe: Subscribe<T>): Live<T> {
  const [state, setState] = useState<{
    key: string | null;
    data: T;
    error: boolean;
  }>({ key: null, data: empty, error: false });
  useEffect(() => {
    if (!key) return;
    return subscribe(
      (data) => setState({ key, data, error: false }),
      () => setState({ key, data: empty, error: true }),
    );
    // `key` encodes every input of `subscribe`; `empty` is a module constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = key !== null && state.key === key;
  return {
    data: current ? state.data : empty,
    loading: key !== null && !current,
    error: current && state.error,
  };
}
