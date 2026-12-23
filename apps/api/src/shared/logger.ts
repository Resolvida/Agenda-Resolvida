import { env } from '../config/env.js';

export const loggerOptions =
  env.NODE_ENV === 'test'
    ? false
    : {
        level: env.NODE_ENV === 'production' ? 'info' : 'debug',
        redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
        ...(env.NODE_ENV === 'development' && { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }),
      };
