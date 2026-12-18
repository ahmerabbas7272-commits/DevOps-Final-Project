import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { startMetricsServer } from './metrics';

const start = async () => {
  await prisma.$connect();
  const server = createApp().listen(env.PORT, (error?: Error) => {
    if (error) throw error;
    console.log(`SUSMS API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
  const metrics = startMetricsServer(env.METRICS_PORT);

  const stop = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    metrics.close();
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
};

start().catch((error) => {
  console.error('The API could not start:', error);
  process.exit(1);
});
