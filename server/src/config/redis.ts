import Redis from 'ioredis';
import logger from '../utils/logger';

let redisClient: Redis | null = null;
let redisAvailable = false;

export const connectRedis = async (): Promise<void> => {
  const url = process.env.REDIS_URL || 'redis://localhost:6379';

  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    enableReadyCheck: true,
    lazyConnect: true,           // don't auto-connect on construction
    connectTimeout: 3000,
    retryStrategy: (times) => {
      // In development, give up fast and warn — don't keep retrying forever
      if (process.env.NODE_ENV !== 'production' && times > 1) return null;
      return Math.min(times * 500, 5000);
    },
  });

  client.on('ready',       () => { redisAvailable = true;  logger.info('Redis ready'); });
  client.on('error',       (err: NodeJS.ErrnoException) => {
    if (err.code === 'ECONNREFUSED') {
      if (redisAvailable) logger.warn('Redis connection lost — caching disabled');
    } else {
      logger.error('Redis error:', { message: err.message });
    }
    redisAvailable = false;
  });
  client.on('reconnecting', () => logger.warn('Redis reconnecting…'));
  client.on('close',        () => { redisAvailable = false; });

  try {
    await client.connect();
    redisClient = client;
  } catch {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Redis is required in production but could not connect');
    }
    logger.warn('Redis unavailable — server will run without caching (development mode)');
  }
};

export const getRedis = (): Redis | null => redisClient;

export const isRedisAvailable = (): boolean => redisAvailable;

/** Cache helpers — all are no-ops when Redis is down in dev */
export const cache = {
  get: async (key: string): Promise<string | null> => {
    if (!redisAvailable || !redisClient) return null;
    return redisClient.get(key);
  },

  set: async (key: string, value: string, ttlSeconds = 3600): Promise<void> => {
    if (!redisAvailable || !redisClient) return;
    await redisClient.setex(key, ttlSeconds, value);
  },

  del: async (...keys: string[]): Promise<void> => {
    if (!redisAvailable || !redisClient || !keys.length) return;
    await redisClient.del(...keys);
  },

  delPattern: async (pattern: string): Promise<void> => {
    if (!redisAvailable || !redisClient) return;
    const keys = await redisClient.keys(pattern);
    if (keys.length) await redisClient.del(...keys);
  },
};

export default getRedis;
