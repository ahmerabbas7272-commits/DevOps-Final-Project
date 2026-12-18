import { createServer } from 'node:http';
import type { RequestHandler } from 'express';
import { collectDefaultMetrics, Histogram, register } from 'prom-client';

const requestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'Time taken to answer an HTTP request',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
});

/** Times every request. The route pattern is the label, never the real address, so IDs do not create new series. */
export const measureRequests: RequestHandler = (req, res, next) => {
  const stop = requestDuration.startTimer();
  res.on('finish', () => {
    const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    stop({ method: req.method, route, status: res.statusCode });
  });
  next();
};

/** Metrics have their own port, so the public site can never serve them. */
export const startMetricsServer = (port: number) => {
  collectDefaultMetrics();
  return createServer(async (_req, res) => {
    res.setHeader('Content-Type', register.contentType);
    res.end(await register.metrics());
  }).listen(port);
};
