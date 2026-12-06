import type { ApiError } from '@/lib/api';
import { messageFor } from '@/lib/errorMessages';

import { Button } from './Button';
import { Banner } from './States';

type Props = {
  running: boolean;
  slow: boolean;
  error: ApiError | null;
  onRetry?: () => void;
};

// Shared feedback for backend commands: "server waking up" after ~5 s, Indonesian error
// message, and "Coba lagi" when the failure may be transient (timeout, network, 5xx).
export function CommandStatus({ running, slow, error, onRetry }: Props) {
  if (running && slow)
    return <Banner variant="warning" text="Server sedang bangun, mohon tunggu…" />;
  if (!error) return null;
  return (
    <Banner
      variant="error"
      text={messageFor(error.code)}
      action={
        error.retryable && onRetry ? (
          <Button variant="secondary" label="Coba lagi" onPress={onRetry} />
        ) : undefined
      }
    />
  );
}
