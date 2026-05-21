import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from './logger';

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

// PowerShell script: tries FindWindow by title "videoframewnd" first, then falls back
// to polling for the Zoom process. Outputs APPROACH:title, APPROACH:process, or APPROACH:none.
const MOVE_ZOOM_PS = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class WinPos {
  [DllImport("user32.dll")]
  public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
  [DllImport("user32.dll")]
  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hAfter, int x, int y, int cx, int cy, uint flags);
}
"@
$hwnd = [WinPos]::FindWindow($null, "videoframewnd")
if ($hwnd -ne [IntPtr]::Zero) {
  Write-Output "APPROACH:title"
  [WinPos]::SetWindowPos($hwnd, [IntPtr]::Zero, -32000, -32000, 0, 0, 0x0001) | Out-Null
} else {
  $deadline = (Get-Date).AddSeconds(10)
  $hwnd = [IntPtr]::Zero
  while ((Get-Date) -lt $deadline) {
    $proc = Get-Process -Name Zoom -ErrorAction SilentlyContinue |
            Where-Object { $_.MainWindowHandle -ne 0 } |
            Select-Object -First 1
    if ($proc) { $hwnd = $proc.MainWindowHandle; break }
    Start-Sleep -Milliseconds 300
  }
  if ($hwnd -ne [IntPtr]::Zero) {
    Write-Output "APPROACH:process"
    [WinPos]::SetWindowPos($hwnd, [IntPtr]::Zero, -32000, -32000, 0, 0, 0x0001) | Out-Null
  } else {
    Write-Output "APPROACH:none"
  }
}
`;

export async function moveZoomWindowOffScreen(): Promise<void> {
  logger.info('Waiting 10s before moving Zoom window offscreen...');
  await new Promise<void>(resolve => setTimeout(resolve, 10_000));
  logger.info('Wait complete — attempting to move Zoom window offscreen...');
  const encoded = Buffer.from(MOVE_ZOOM_PS, 'utf16le').toString('base64');
  const { stdout } = await execAsync(`powershell -NoProfile -NonInteractive -EncodedCommand ${encoded}`);
  const approach = stdout.trim();
  if (approach === 'APPROACH:title') {
    logger.info('Zoom window moved offscreen via FindWindow title "videoframewnd".');
  } else if (approach === 'APPROACH:process') {
    logger.info('Zoom window moved offscreen via Zoom process handle (fallback).');
  } else {
    logger.warn('Zoom window not found — no window was moved offscreen.');
  }
}
