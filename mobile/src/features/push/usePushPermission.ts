import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { pushEnabled, readPermission, type PushPermission } from './registration';

// Re-read on focus: the user may have changed it in Android settings meanwhile.
export function usePushPermission(): PushPermission | 'skipped' | null {
  const [permission, setPermission] = useState<PushPermission | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!pushEnabled()) return;
      let active = true;
      readPermission()
        .then((p) => {
          if (active) setPermission(p);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );
  return pushEnabled() ? permission : 'skipped';
}
