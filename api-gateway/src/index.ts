import dotenv from 'dotenv';
dotenv.config();

import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { HttpError } from './lib/http';
import { authenticate } from './middleware/auth';
import { requestLogger } from './middleware/logger';
import { router } from './routes';

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: config.corsOrigins, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);
app.use(rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/login', rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many login attempts. Try again in a minute.' } }));

app.get('/health/live', (_req, res) => res.json({ status: 'UP', service: 'api-gateway' }));
app.get('/health/ready', (_req, res) => res.json({ status: 'UP', service: 'api-gateway' }));
app.get('/health', (_req, res) => res.json({ status: 'UP', service: 'api-gateway', timestamp: new Date().toISOString() }));
app.get('/api/health', (_req, res) => res.json({ status: 'UP', service: 'api-gateway', timestamp: new Date().toISOString() }));

app.use('/api', authenticate, router);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ message: error.message });
  }
  console.error(error);
  return res.status(500).json({ message: 'Internal server error' });
});

app.listen(config.port, () => {
  console.log(`api-gateway listening on ${config.port}`);
});
