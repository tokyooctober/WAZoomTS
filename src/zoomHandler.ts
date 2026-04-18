import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Matches standard Zoom meeting URLs, e.g.:
//   https://zoom.us/j/123456789?pwd=abcXYZ
//   https://us02web.zoom.us/j/123456789?pwd=abcXYZ
const ZOOM_URL_REGEX = /https:\/\/(?:[\w-]+\.)?zoom\.us\/j\/(\d+)(?:\?pwd=([\w-]+))?/gi;

/**
 * Scans `text` for all Zoom meeting URLs and returns a `zoommtg://` deep link
 * for the *last* one found (most recent link in the message).
 * Returns null if no Zoom link is present.
 */
export function extractZoomLink(text: string): string | null {
  const matches = [...text.matchAll(ZOOM_URL_REGEX)];
  if (matches.length === 0) return null;

  const last = matches[matches.length - 1];
  const confno = last[1];
  const pwd = last[2] ? `&pwd=${last[2]}` : '';
  return `zoommtg://zoom.us/join?confno=${confno}${pwd}`;
}

/**
 * Opens the given `zoommtg://` URL using the Windows shell,
 * which hands it off to the Zoom native app.
 */
export async function launchZoom(zoommtgUrl: string): Promise<void> {
  // `start ""` opens the URI with its registered Windows handler (Zoom app)
  await execAsync(`start "" "${zoommtgUrl}"`);
}
