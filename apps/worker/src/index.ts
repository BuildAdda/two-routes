import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { connectDb, disconnectDb } from '@tworoutes/db';
import { QUEUES } from '@tworoutes/shared';
import { env } from './env';
import { closeEmailTransport, processEmail } from './jobs/email';
import { refreshFxRate } from './jobs/fx';
import { runRetention } from './jobs/retention';
import { processWhatsapp } from './jobs/whatsapp';
import { logger } from './logger';

/** Hard limit for a graceful shutdown before the process is forced to exit. */
const SHUTDOWN_TIMEOUT_MS = 25_000;

const jobContext = (job: Job | undefined) => ({ queue: job?.queueName, jobId: job?.id, job: job?.name, attempt: (job?.attemptsMade ?? 0) + 1 });

/**
 * Wraps a processor: logs failures with the job's context and rethrows so BullMQ
 * applies the retry/backoff policy (UnrecoverableError skips retries).
 */
function withJobLogging<T>(handler: (job: Job) => Promise<T>) {
  return async (job: Job): Promise<T> => {
    const started = Date.now();
    try {
      const result = await handler(job);
      logger.debug({ ...jobContext(job), ms: Date.now() - started }, 'Job done');
      return result;
    } catch (err) {
      logger.error({ err, ...jobContext(job), ms: Date.now() - started }, 'Job processor error');
      throw err;
    }
  };
}

async function main(): Promise<void> {
  await connectDb(env.MONGO_URI, (m) => logger.info(m));
  // BullMQ needs maxRetriesPerRequest: null on its connection; the cache client keeps defaults.
  const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
  const cache = new Redis(env.REDIS_URL);
  connection.on('error', (err) => logger.error({ err }, 'Redis (queue) error'));
  cache.on('error', (err) => logger.error({ err }, 'Redis (cache) error'));

  const defaultJobOptions = { attempts: 5, backoff: { type: 'exponential' as const, delay: 5_000 }, removeOnComplete: 1000, removeOnFail: 5000 };
  const queues = {
    email: new Queue(QUEUES.email, { connection, defaultJobOptions }),
    whatsapp: new Queue(QUEUES.whatsapp, { connection, defaultJobOptions }),
    scheduled: new Queue(QUEUES.scheduled, { connection, defaultJobOptions: { ...defaultJobOptions, attempts: 2 } }),
  };
  for (const queue of Object.values(queues)) {
    queue.on('error', (err) => logger.error({ err, queue: queue.name }, 'Queue error'));
  }

  // Repeating jobs (idempotent: same scheduler id is updated, not duplicated).
  await queues.scheduled.upsertJobScheduler('fx-refresh', { every: 15 * 60_000 }, { name: 'fx' });
  await queues.scheduled.upsertJobScheduler('retention-daily', { pattern: '0 30 2 * * *', tz: 'Asia/Kolkata' }, { name: 'retention' });

  const workers = [
    new Worker(QUEUES.email, withJobLogging((job) => processEmail(job.data)), { connection, concurrency: 5 }),
    new Worker(QUEUES.whatsapp, withJobLogging((job) => processWhatsapp(job.data)), {
      connection,
      concurrency: 5,
      limiter: { max: 60, duration: 1000 }, // stay under Meta's per-second limits
    }),
    new Worker(
      QUEUES.scheduled,
      withJobLogging(async (job) => {
        if (job.name === 'fx') return refreshFxRate(cache);
        if (job.name === 'retention') return runRetention(queues);
        throw new Error(`Unknown scheduled job: ${job.name}`);
      }),
      // Retention can run for minutes (archives are written one by one): a longer lock avoids false "stalled" re-runs.
      { connection, concurrency: 1, lockDuration: 5 * 60_000 },
    ),
  ];
  for (const worker of workers) {
    worker.on('failed', (job, err) => {
      const attempts = job?.opts.attempts ?? 1;
      const final = (job?.attemptsMade ?? 0) >= attempts;
      logger.error({ err, ...jobContext(job), attemptsMade: job?.attemptsMade, attempts }, final ? 'Job failed permanently' : 'Job failed; will retry');
    });
    worker.on('stalled', (jobId) => logger.warn({ queue: worker.name, jobId }, 'Job stalled; it will be re-run'));
    worker.on('error', (err) => logger.error({ err, queue: worker.name }, 'Worker error'));
  }

  // Fresh rate at startup so prices are right immediately.
  await refreshFxRate(cache).catch((err: unknown) => logger.warn({ err }, 'Initial FX refresh failed; using last known rate'));
  logger.info('Worker started: email, whatsapp, fx (15 min), retention (daily 02:30 IST)');

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, closing workers`);
    const force = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    force.unref();

    const report = (step: string, results: PromiseSettledResult<unknown>[]) => {
      for (const r of results) if (r.status === 'rejected') logger.error({ err: r.reason, step }, 'Shutdown step failed');
      return results.every((r) => r.status === 'fulfilled');
    };
    let clean = true;
    // Order matters: stop taking jobs (lets running jobs finish), then queues, then connections.
    clean = report('workers', await Promise.allSettled(workers.map((w) => w.close()))) && clean;
    clean = report('queues', await Promise.allSettled(Object.values(queues).map((q) => q.close()))) && clean;
    closeEmailTransport();
    clean = report('redis', await Promise.allSettled([connection.quit(), cache.quit()])) && clean;
    clean = report('mongo', await Promise.allSettled([disconnectDb()])) && clean;
    clearTimeout(force);
    logger.info({ clean }, 'Worker stopped');
    process.exit(clean ? 0 : 1);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

process.on('unhandledRejection', (reason) => logger.error({ err: reason }, 'Unhandled promise rejection'));
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception; exiting');
  process.exit(1);
});

main().catch((err: unknown) => {
  logger.fatal({ err }, 'Worker failed to start');
  process.exit(1);
});
