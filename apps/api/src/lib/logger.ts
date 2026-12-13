import pino from 'pino';

const isProd = process.env.NODE_ENV === 'production';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash', '*.code', '*.token', '*.refreshToken', 'req.headers["x-revalidate-secret"]'],
  ...(isProd ? {} : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } } }),
});
