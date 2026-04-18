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

// OBS WebSocket settings (optional — defaults to localhost:4455, no password)
export const OBS_HOST = process.env.OBS_HOST || 'localhost';
export const OBS_PORT = process.env.OBS_PORT || '4455';
export const OBS_PASSWORD = process.env.OBS_PASSWORD || '';
