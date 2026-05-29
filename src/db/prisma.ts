import { PrismaClient } from '@prisma/client';
import { logger } from '../config/logger';

// Prisma recommends a singleton pattern.
// In development, module hot-reload can create multiple instances without this.
declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    log: [
      { level: 'error', emit: 'event' },
      { level: 'warn', emit: 'event' },
    ],
  });
}

export const prisma: PrismaClient =
  global.__prisma ?? createPrismaClient();

if (process.env['NODE_ENV'] !== 'production') {
  global.__prisma = prisma;
}

// Forward Prisma events to our logger
prisma.$on('error' as never, (e: unknown) => {
  logger.error('Prisma error', { event: e });
});

prisma.$on('warn' as never, (e: unknown) => {
  logger.warn('Prisma warning', { event: e });
});

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  logger.info('Database connected successfully');
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  logger.info('Database disconnected');
}
