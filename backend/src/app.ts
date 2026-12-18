import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { measureRequests } from './metrics';
import { requireAppHeader } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { apiLimiter } from './middleware/limits';
import { apiRoutes } from './routes';

export const createApp = () => {
  const app = express();
  // One proxy (nginx) sits in front of the API and sets the client address.
  app.set('trust proxy', 1);
  app.use(measureRequests);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true, exposedHeaders: ['Content-Disposition'] }));

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'disconnected' });
    }
  });

  app.use('/api', apiLimiter, requireAppHeader, express.json({ limit: '1mb' }), cookieParser(), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', apiRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
