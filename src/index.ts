import { logger } from './logger';
import { startBot } from './bot';

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${reason}`);
});

startBot().catch((err) => {
  logger.error(`Fatal error: ${err.message}`);
  process.exit(1);
});
