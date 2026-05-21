import OBSWebSocket from 'obs-websocket-js';
import { logger } from './logger';
import { OBS_HOST, OBS_PORT, OBS_PASSWORD } from './config';

/**
 * Connects to OBS Studio via WebSocket, starts recording, then disconnects.
 * If OBS is not running or the connection fails, logs a warning and continues
 * without throwing — recording is best-effort and must not block Zoom launch.
 */
export async function startObsRecording(): Promise<void> {
  const obs = new OBSWebSocket();
  const url = `ws://${OBS_HOST}:${OBS_PORT}`;

  try {
    await obs.connect(url, OBS_PASSWORD || undefined);
    logger.info('OBS connected — starting recording');

    await obs.call('StartRecord');
    logger.info('OBS recording started');
  } catch (err) {
    logger.warn(`OBS recording skipped: ${(err as Error).message}`);
  } finally {
    try {
      await obs.disconnect();
    } catch (err) {
      logger.warn(`OBS disconnect failed: ${(err as Error).message}`);
    }
  }
}
