import app from './app';
import { config } from './config/env';
import { logger } from './config/logger';
import { connectDatabase, disconnectDatabase } from './db/prisma';

async function bootstrap(): Promise<void> {
  // Connect to PostgreSQL first — fail fast if DB is unreachable
  await connectDatabase();

  const server = app.listen(config.PORT, () => {
    logger.info(`🚀 RAG Backend running`, {
      port: config.PORT,
      env: config.NODE_ENV,
    });
  });

  // ── Graceful shutdown ──────────────────────────────────────────────────────
  // On SIGTERM/SIGINT:
  // 1. Stop accepting new connections
  // 2. Finish in-flight requests
  // 3. Disconnect DB
  const gracefulShutdown = async (signal: string): Promise<void> => {
    logger.info(`Received ${signal}, starting graceful shutdown`);

    server.close(async () => {
      logger.info('HTTP server closed');
      await disconnectDatabase();
      logger.info('Shutdown complete');
      process.exit(0);
    });

    // Force exit if shutdown takes too long
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10_000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  // ── Unhandled rejections ───────────────────────────────────────────────────
  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { reason });
    // In production, exit and let process manager restart
    if (config.NODE_ENV === 'production') process.exit(1);
  });

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', { error });
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal: bootstrap failed', err);
  process.exit(1);
});
