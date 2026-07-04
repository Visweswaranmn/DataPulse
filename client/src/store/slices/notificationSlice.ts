import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { notificationApi } from '../../api/notification.api';
import type { NotificationState, NotificationItem } from '../../types/notification.types';

const initial: NotificationState = {
  items: [],
  unreadCount: 0,
  isLoading: false,
  error: null,
};

const msg = (err: unknown, fb: string) => {
  const e = err as { response?: { data?: { message?: string } } };
  return e.response?.data?.message ?? fb;
};

export const fetchNotifications = createAsyncThunk(
  'notifications/fetch',
  async (_: void, { rejectWithValue }) => {
    try {
      const res = await notificationApi.list({ limit: 20 });
      return res.data.data;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load notifications')); }
  }
);

export const fetchUnreadCount = createAsyncThunk(
  'notifications/fetchUnreadCount',
  async (_: void, { rejectWithValue }) => {
    try {
      const res = await notificationApi.getUnreadCount();
      return res.data.data.count;
    } catch (err) { return rejectWithValue(msg(err, 'Failed to load unread count')); }
  }
);

export const markNotificationRead = createAsyncThunk(
  'notifications/markRead',
  async (id: string, { rejectWithValue }) => {
    try { await notificationApi.markAsRead(id); return id; }
    catch (err) { return rejectWithValue(msg(err, 'Failed to mark notification as read')); }
  }
);

export const markAllNotificationsRead = createAsyncThunk(
  'notifications/markAllRead',
  async (_: void, { rejectWithValue }) => {
    try { await notificationApi.markAllAsRead(); return true; }
    catch (err) { return rejectWithValue(msg(err, 'Failed to mark all as read')); }
  }
);

const notificationSlice = createSlice({
  name: 'notifications',
  initialState: initial,
  reducers: {
    clearNotificationError(state) { state.error = null; },
    /** Pushed by the Socket.IO hook when a notification arrives live. */
    notificationReceived(state, action: PayloadAction<NotificationItem>) {
      state.items.unshift(action.payload);
      state.unreadCount += 1;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchNotifications.pending,   (s) => { s.isLoading = true; s.error = null; })
     .addCase(fetchNotifications.fulfilled, (s, a) => {
       s.isLoading = false;
       s.items = a.payload.notifications;
       s.unreadCount = a.payload.unreadCount;
     })
     .addCase(fetchNotifications.rejected,  (s, a) => { s.isLoading = false; s.error = a.payload as string; })

     .addCase(fetchUnreadCount.fulfilled, (s, a) => { s.unreadCount = a.payload; })

     .addCase(markNotificationRead.fulfilled, (s, a) => {
       const item = s.items.find((n) => n._id === a.payload);
       if (item && !item.isRead) { item.isRead = true; s.unreadCount = Math.max(0, s.unreadCount - 1); }
     })

     .addCase(markAllNotificationsRead.fulfilled, (s) => {
       s.items.forEach((n) => { n.isRead = true; });
       s.unreadCount = 0;
     });
  },
});

export const { clearNotificationError, notificationReceived } = notificationSlice.actions;
export default notificationSlice.reducer;
