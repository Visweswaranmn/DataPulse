import { runDueSchedules } from '../services/schedule.service';
import logger from './logger';

// Dependency-free scheduler: a 60-second interval that runs any due report
// schedules. Matches the app's "no heavy deps" convention — a cron library
// would be overkill for a single periodic sweep, and this survives restarts
// because due-ness is derived from each schedule's persisted nextRunAt.

const TICK_MS = 60_000;
let timer: NodeJS.Timeout | null = null;

export const startScheduler = (): void => {
  if (timer) return;
  timer = setInterval(() => {
    runDueSchedules().catch((err) => logger.error('Scheduler tick failed', { err }));
  }, TICK_MS);
  // Don't keep the event loop alive solely for the ticker.
  timer.unref?.();
  logger.info('Report scheduler started (60s tick)');
};

export const stopScheduler = (): void => {
  if (timer) { clearInterval(timer); timer = null; }
};
