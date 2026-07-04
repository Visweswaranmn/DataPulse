import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../store';
import {
  fetchNotifications, fetchUnreadCount, markNotificationRead, markAllNotificationsRead,
  clearNotificationError,
} from '../store/slices/notificationSlice';

export const useNotifications = () => {
  const dispatch = useDispatch<AppDispatch>();
  const state    = useSelector((s: RootState) => s.notifications);

  return {
    ...state,
    fetchNotifications: () => dispatch(fetchNotifications()),
    fetchUnreadCount:   () => dispatch(fetchUnreadCount()),
    markAsRead:         (id: string) => dispatch(markNotificationRead(id)),
    markAllAsRead:      () => dispatch(markAllNotificationsRead()),
    clearError:         () => dispatch(clearNotificationError()),
  };
};
