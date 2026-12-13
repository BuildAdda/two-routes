import { createServer } from 'node:http';
import { connectDb, disconnectDb } from '@tworoutes/db';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { emailQueue, whatsappQueue } from './lib/queue';
import { queueConnection, redis } from './lib/redis';
import { setupSocket } from './modules/chat/socket';

const SHUTDOWN_TIMEOUT_MS = 15_000;

async function main(): Promise<void> {
  await connectDb(env.MONGO_URI, (msg) => logger.info(msg));
  const app = createApp();
  const server = createServer(app);
  const io = setupSocket(server);

  // Startup errors (EADDRINUSE, EACCES) arrive as events, not exceptions.
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(env.PORT, () => {
      server.off('error', reject);
      resolve();
    });
  });
  logger.info(`API listening on :${env.PORT} (${env.NODE_ENV})`);
  server.on('error', (err) => logger.error({ err }, 'HTTP server error'));

  // Graceful shutdown: stop new requests, finish current ones, close connections.
  let closing = false;
  const shutdown = async (reason: string, exitCode = 0): Promise<void> => {
    if (closing) return;
    closing = true;
    logger.info(`${reason}: shutting down`);
    const force = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();
    try {
      await new Promise<void>((resolve) => io.close(() => resolve()));
      // io.close() also closes the HTTP server; ERR_SERVER_NOT_RUNNING is expected then.
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err && (err as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING' ? reject(err) : resolve())),
      );
      const queues = await Promise.allSettled([emailQueue.close(), whatsappQueue.close()]);
      const clients = await Promise.allSettled([redis.quit(), queueConnection.quit()]);
      for (const r of [...queues, ...clients]) {
        if (r.status === 'rejected') logger.warn({ err: r.reason }, 'Connection did not close cleanly');
      }
      await disconnectDb();
      process.exit(exitCode);
    } catch (err) {
      logger.error({ err }, 'Shutdown error');
      process.exit(1);
    }
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  // A stray rejection is a bug but the process state is still sound: log it and keep serving.
  process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled promise rejection'));
  // After an uncaught exception the process state is unknown: drain and exit so the orchestrator restarts us.
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception');
    void shutdown('uncaughtException', 1);
  });
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'API failed to start');
  process.exit(1);
});
