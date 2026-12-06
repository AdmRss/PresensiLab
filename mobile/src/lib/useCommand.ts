import { useCallback, useRef, useState } from 'react';

import { ApiError, type CommandOptions } from './api';

type CommandState = { running: boolean; slow: boolean; error: ApiError | null };

// Runs a backend command and tracks running / slow ("server waking up") / error state, with a
// retry of the last call. Success is whatever the command resolves to after the server commits.
export function useCommand<A extends unknown[], R>(
  command: (options: CommandOptions, ...args: A) => Promise<R>,
) {
  const [state, setState] = useState<CommandState>({
    running: false,
    slow: false,
    error: null,
  });
  const lastArgs = useRef<A | null>(null);

  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      lastArgs.current = args;
      setState({ running: true, slow: false, error: null });
      try {
        const result = await command(
          { onSlow: () => setState((s) => ({ ...s, slow: true })) },
          ...args,
        );
        setState({ running: false, slow: false, error: null });
        return result;
      } catch (error) {
        setState({ running: false, slow: false, error: toApiError(error) });
        return undefined;
      }
    },
    [command],
  );

  const retry = useCallback(
    () => (lastArgs.current ? run(...lastArgs.current) : Promise.resolve(undefined)),
    [run],
  );
  const reset = useCallback(() => setState({ running: false, slow: false, error: null }), []);

  return { ...state, run, retry, reset };
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const code = (error as { code?: unknown })?.code;
  if (typeof code === 'string' && code.startsWith('auth/')) return new ApiError(code, 0);
  return new ApiError('UNKNOWN', 0);
}
