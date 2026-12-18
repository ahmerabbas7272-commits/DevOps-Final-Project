import { tmpdir } from 'node:os';
import path from 'node:path';

export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? 'mysql://susms:devpass@localhost:3307/susms_test';

// The suite empties every table, so refuse anything that is not clearly a test database.
if (!new URL(testDatabaseUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name ends in "_test"');
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: testDatabaseUrl,
  JWT_SECRET: 'test-only-secret-that-is-long-enough-0123456789',
  APP_TIMEZONE: 'Asia/Karachi',
  AUTH_RATE_LIMIT_MAX: '8',
  MAX_UPLOAD_MB: '1',
  UPLOAD_DIR: path.join(tmpdir(), 'susms-test-uploads'),
});
