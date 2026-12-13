import pino from 'pino';

const isProd = process.env.NODE_ENV === 'production';

export const logger = pino({
  name: 'worker',
  level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
  ...(isProd ? {} : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } } }),
});
