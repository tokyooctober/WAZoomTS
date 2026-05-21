import { logger } from './logger';
import { startBot } from './bot';

logger.info('Usage: npx tsx src/index.ts [--date <yesterday|YYYY-MM-DD>]');

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${String(reason)}`);
});

startBot().catch((err: unknown) => {
  logger.error(`Fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
