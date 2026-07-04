import { configureStore } from '@reduxjs/toolkit';
import authReducer      from './slices/authSlice';
import analyticsReducer from './slices/analyticsSlice';
import uploadReducer    from './slices/uploadSlice';
import teamReducer      from './slices/teamSlice';
import billingReducer   from './slices/billingSlice';
import adminReducer     from './slices/adminSlice';
import notificationReducer from './slices/notificationSlice';

export const store = configureStore({
  reducer: {
    auth:      authReducer,
    analytics: analyticsReducer,
    uploads:   uploadReducer,
    team:      teamReducer,
    billing:   billingReducer,
    admin:     adminReducer,
    notifications: notificationReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
