import { useState, useEffect, useCallback, useRef } from 'react';
import NotificationContext from './NotificationContextValue';
import { useAuth } from './useAuth';
import * as notificationService from '../services/notificationService';

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const pendingRefresh = useRef(null);

  const refreshCount = useCallback(() => {
    if (!isAuthenticated || document.visibilityState === 'hidden') return Promise.resolve();
    if (pendingRefresh.current) return pendingRefresh.current;

    const request = notificationService.getUnreadCount()
      .then(res => setUnreadCount(res.data.count))
      .catch(error => {
        console.error('Failed to refresh notification count:', error);
      })
      .finally(() => {
        if (pendingRefresh.current === request) pendingRefresh.current = null;
      });
    pendingRefresh.current = request;
    return request;
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    void refreshCount();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void refreshCount();
    }, 60000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshCount();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, refreshCount]);

  return (
    <NotificationContext.Provider value={{ unreadCount: isAuthenticated ? unreadCount : 0, refreshCount }}>
      {children}
    </NotificationContext.Provider>
  );
}
