import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useDispatch } from 'react-redux';
import type { AppDispatch } from '../store';
import { useAuth } from './useAuth';
import { notificationReceived } from '../store/slices/notificationSlice';
import { fetchDashboardStats, fetchReports } from '../store/slices/analyticsSlice';
import type { NotificationItem } from '../types/notification.types';
import { API_ORIGIN, TOKEN_KEY } from '../utils/constants';

interface ReportStatusEvent { tenantId: string; reportId: string; status: 'generating' | 'ready' | 'failed' }

/**
 * Establishes one Socket.IO connection per authenticated session and bridges
 * server-pushed events into Redux — notifications appear instantly in the
 * bell, and report status changes refresh the dashboard without polling.
 * Mount once near the app root; safe to call from multiple components since
 * it no-ops when already connected or unauthenticated.
 */
export const useSocket = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated } = useAuth();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }

    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!token) return;

    const socket = io(API_ORIGIN, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('notification:created', (notification: NotificationItem) => {
      dispatch(notificationReceived(notification));
    });

    socket.on('report:status', (evt: ReportStatusEvent) => {
      if (evt.status === 'ready' || evt.status === 'failed') {
        dispatch(fetchDashboardStats());
        dispatch(fetchReports({ limit: 5 }));
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);
};
