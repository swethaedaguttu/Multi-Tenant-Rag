import { Router, Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { config } from '../config/env';

const router = Router();

/**
 * GET /health
 * Returns service health including database connectivity.
 * Used by Docker health checks and load balancers.
 */
router.get('/', async (_req: Request, res: Response) => {
  let dbStatus: 'healthy' | 'unhealthy' = 'unhealthy';

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'healthy';
  } catch {
    dbStatus = 'unhealthy';
  }

  const status = dbStatus === 'healthy' ? 200 : 503;

  res.status(status).json({
    success: dbStatus === 'healthy',
    status: dbStatus === 'healthy' ? 'ok' : 'degraded',
    environment: config.NODE_ENV,
    timestamp: new Date().toISOString(),
    services: {
      database: dbStatus,
    },
  });
});

export default router;
