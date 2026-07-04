/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  moduleNameMapper: { '^uuid$': '<rootDir>/tests/__mocks__/uuid.ts' },
  testTimeout: 30000,
  maxWorkers: 1, // single shared in-memory MongoDB instance — tests must run serially
  forceExit: true,
};
