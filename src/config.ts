import * as dotenv from 'dotenv';

dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

/** Phone number digits only, e.g. "15551234567" */
export const WATCH_PHONE = requireEnv('WATCH_PHONE');

/** Standard phone-based JID */
export const WATCH_JID = `${WATCH_PHONE}@s.whatsapp.net`;

/** Optional pinned LID JID, e.g. "123456789@lid". Skips auto-discovery when set. */
export const WATCH_LID = process.env.WATCH_LID || '';

/** Optional broadcast list JIDs (comma-separated) to accept as the watched contact, e.g. "1622356902@broadcast" */
export const WATCH_BROADCAST: string[] = (process.env.WATCH_BROADCAST || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

// OBS WebSocket settings (optional — defaults to localhost:4455, no password)
export const OBS_HOST = process.env.OBS_HOST || 'localhost';
export const OBS_PORT = process.env.OBS_PORT || '4455';
export const OBS_PASSWORD = process.env.OBS_PASSWORD || '';
