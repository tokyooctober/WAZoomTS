import { createLogger, format, transports } from 'winston';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ override: true });

const { combine, timestamp, printf, colorize } = format;

const logFormat = printf(({ level, message, timestamp: ts }) => {
  return `${String(ts)} [${level}] ${String(message)}`;
});

export const logger = createLogger({
  level: (process.env.LOG_LEVEL || 'debug').trim(),
  format: combine(timestamp(), logFormat),
  transports: [
    new transports.Console({
      format: combine(colorize(), timestamp(), logFormat),
    }),
    new transports.File({
      filename: path.join('logs', 'bot.log'),
      maxsize: 5 * 1024 * 1024, // 5 MB
      maxFiles: 3,
      tailable: true,
    }),
  ],
});
