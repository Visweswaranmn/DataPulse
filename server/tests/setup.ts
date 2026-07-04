import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Real email sending (Ethereal test inbox) makes a network call on first use —
// slow and flaky in a sandboxed/offline test run. Every email.service export
// is fire-and-forget from the caller's perspective, so a no-op mock is a
// faithful stand-in for "email delivery succeeded".
jest.mock('../src/services/email.service', () => ({
  sendWelcomeEmail:       jest.fn().mockResolvedValue(undefined),
  sendVerificationEmail:  jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendInviteEmail:        jest.fn().mockResolvedValue(undefined),
  // No real provider in tests — matches the "Ethereal fallback" case, so
  // sendInvite's emailConfigured field behaves the same as an unconfigured
  // local dev environment.
  isEmailConfigured:      jest.fn().mockReturnValue(false),
}));

process.env.NODE_ENV            = 'test';
process.env.JWT_SECRET          = 'test-access-secret';
process.env.JWT_REFRESH_SECRET  = 'test-refresh-secret';
process.env.JWT_EXPIRES_IN      = '1h';
process.env.JWT_REFRESH_EXPIRES_IN = '1d';
process.env.CLIENT_URL          = 'http://localhost:3000';
process.env.USE_LOCAL_STORAGE   = 'true';

let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
  process.env.MONGODB_URI = mongo.getUri();
  await mongoose.connect(process.env.MONGODB_URI);
}, 60000);

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
