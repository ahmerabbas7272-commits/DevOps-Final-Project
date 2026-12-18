import { execSync } from 'node:child_process';
import { testDatabaseUrl } from './env';

export default () => {
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: testDatabaseUrl },
  });
};
