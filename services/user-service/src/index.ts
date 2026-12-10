import dotenv from 'dotenv';
dotenv.config();

import cors from 'cors';
import express from 'express';
import { prisma } from './lib/prisma';
import { errorHandler } from './middleware/errorHandler';
import { requireInternal } from './middleware/internalAuth';
import { router } from './routes';

const serviceName = process.env.SERVICE_NAME || 'user-service';
const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '1mb' }));

async function databaseStatus() {
  await prisma.$queryRaw`SELECT 1`;
}

app.get('/health/live', (_req, res) => {
  res.json({ status: 'UP', service: serviceName });
});

app.get('/health/ready', async (_req, res) => {
  try {
    await databaseStatus();
    res.json({ status: 'UP', service: serviceName, database: 'UP' });
  } catch {
    res.status(503).json({ status: 'DOWN', service: serviceName, database: 'DOWN' });
  }
});

app.get('/health', async (_req, res) => {
  const timestamp = new Date().toISOString();
  try {
    await databaseStatus();
    res.json({ status: 'UP', service: serviceName, database: 'UP', timestamp });
  } catch {
    res.status(503).json({ status: 'DOWN', service: serviceName, database: 'DOWN', timestamp });
  }
});

app.use(requireInternal);
app.use(router);
app.use(errorHandler);

const port = Number(process.env.PORT || 4001);
const server = app.listen(port, () => {
  console.log(`${serviceName} listening on ${port}`);
});

async function shutdown() {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
