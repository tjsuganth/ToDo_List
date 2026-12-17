'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  enableNotifications,
  getNotificationPermission,
  NOTIFICATION_EVENT,
  type PermissionState,
} from './notifications';

export function useNotificationPermission() {
  const [permission, setPermission] = useState<PermissionState | null>(null);

  useEffect(() => {
    const update = () => setPermission(getNotificationPermission());
    update();
    window.addEventListener(NOTIFICATION_EVENT, update);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener(NOTIFICATION_EVENT, update);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  const request = useCallback(async () => {
    const next = await enableNotifications();
    setPermission(next);
    return next;
  }, []);

  return { permission, request };
}
