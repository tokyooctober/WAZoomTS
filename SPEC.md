# Spec: WaZoomTS

## Objective

A locally-running TypeScript bot that:
1. Connects to WhatsApp using Baileys (QR-code auth, multi-file session store)
2. Watches for messages from a configured contact (by phone number)
3. Log and print every message received to screen.
4. Detects Zoom meeting links in those messages — if multiple links are present, uses the unread latest (last) one
5. Converts `https://zoom.us/j/<id>?pwd=<pwd>` links to `zoommtg://zoom.us/join?confno=<id>&pwd=<pwd>`
6. Launches the Zoom native Windows app via the `zoommtg://` URI scheme
7. Using API to start recording in Obstudio.
8. Moves the Zoom small profile window off-screen after Zoom is launched.
9. Logs every detection and launch event with a timestamp

**Target user:** Single operator running this on their own Windows PC, 24/7.  
**Success:** Receiving a Zoom invite link from the configured contact automatically opens Zoom.

## Tech Stack

- **Runtime:** Node.js 20+
- **Language:** TypeScript 5+
- **WA library:** `@whiskeysockets/baileys` (latest)
- **Config:** `dotenv` + `.env` file
- **Logging:** `winston` (console + rotating file transport)
- **URL launch:** Node.js `child_process.exec` with `start` (Windows shell)
- **Dev runner:** `tsx` (ts-node-style execution without separate compile step)

## Commands

```
Install:        npm install
Dev (default):  npx tsx src/index.ts
Dev (yesterday):npx tsx src/index.ts --date yesterday
Dev (specific): npx tsx src/index.ts --date 2026-04-23
Build:          npx tsc
Start:          node dist/index.js
Start (date):   node dist/index.js --date yesterday
Lint:           npx eslint src/ --ext .ts
Test:           npx jest
```

## CLI Parameters

| Flag             | Values                       | Default     | Description                                                    |
|------------------|------------------------------|-------------|----------------------------------------------------------------|
| `--date <value>` | `yesterday` or `YYYY-MM-DD` | today (now) | Treat messages from midnight of this date onward as unread |

**Behavior:**
- When omitted, `botStartTime` is set to the current Unix timestamp (existing behavior — only messages arriving after the bot starts are processed).
- When `--date yesterday` or `--date 2026-04-23` is provided, `botStartTime` is set to **00:00:00 local time** on that date. Messages from that date onward (up to now) are treated as unread and processed normally.
- Invalid values (unrecognized strings, malformed dates, future dates) cause the bot to print an error and exit with a non-zero code.

## Project Structure

```
WaZoomTS/
├── src/
│   ├── index.ts                    # Entry point — wires up bot and starts it
│   ├── bot.ts                      # Baileys connection, session management, message routing
│   ├── cli.ts                      # Parses process.argv; resolves --date to a Unix timestamp
│   ├── zoomHandler.ts              # Zoom URL detection, zoommtg:// conversion, Windows launch
│   ├── logger.ts                   # Winston logger setup
│   └── config.ts                   # Config loader (reads .env, validates required fields)
│   └── __tests__/
│       └── zoomHandler.test.ts     # Unit tests for URL parsing
├── auth_info_baileys/              # Baileys session files (gitignored)
├── logs/                           # Log output (gitignored)
├── .env                            # Runtime config (gitignored)
├── .env.example                    # Template committed to repo
├── tsconfig.json
├── package.json
└── SPEC.md
```

## Code Style

```typescript
// zoomHandler.ts — core detection + launch logic
const ZOOM_URL_REGEX = /https:\/\/(?:[\w-]+\.)?zoom\.us\/j\/(\d+)(?:\?pwd=([\w-]+))?/gi;

export function extractZoomLink(text: string): string | null {
  // Collect all matches; return the last one (most recent link in the message)
  const matches = [...text.matchAll(ZOOM_URL_REGEX)];
  if (matches.length === 0) return null;
  const last = matches[matches.length - 1];
  const confno = last[1];
  const pwd = last[2] ? `&pwd=${last[2]}` : '';
  return `zoommtg://zoom.us/join?confno=${confno}${pwd}`;
}

export async function launchZoom(zoommtgUrl: string): Promise<void> {
  await execAsync(`start "" "${zoommtgUrl}"`);
}
```

- Use `async/await`, no raw `.then()` chains
- No classes unless required — prefer plain functions
- All config via `.env`; no hardcoded values
- Errors are caught and logged; bot continues running

## Testing Strategy

- **Framework:** Jest + `ts-jest`
- **Location:** `src/__tests__/`
- **What to test:**
  - `extractZoomLink()` — valid links, no link, multiple links (last wins), links with/without password
  - Config validation (missing `WATCH_PHONE`)
  - test zoom link not launch for read msg
  - test unread zoom link used to launch zoom.
  - test API to start recording in OBStudio.
  - `parseDateArg('yesterday')` → midnight of local yesterday (Unix seconds)
  - `parseDateArg('2026-04-23')` → midnight of that date (Unix seconds)
  - `parseDateArg(undefined)` → current time (≈ `Date.now() / 1000`)
  - Invalid value (`'foo'`, `'2099-99-99'`) → throws / exits non-zero
  - `isUnread()` with a date-override botStartTime — messages before midnight excluded, messages after midnight included
- **What NOT to test:** Baileys connection (requires live WhatsApp session)

## Boundaries

- **Always:**
  - Log every Zoom detection with full URL and timestamp
  - Validate `WATCH_PHONE` is set before starting
  - Gitignore `auth_info_baileys/`, `logs/`, `.env`
  - On `SIGINT` (`^C`) or `SIGTERM`: set a `shuttingDown` flag, call `sock.end()` to close the WebSocket gracefully, wait 500 ms for `saveCreds` to flush, then `process.exit(0)`. The `connection === 'close'` reconnect loop must check `shuttingDown` and skip reconnect during this window.

- **Ask first:**
  - Adding new npm dependencies
  - Changing the Baileys auth strategy
  - Adding WhatsApp reply behavior

- **Config env vars:**
  | Variable | Required | Description |
  |----------|----------|-------------|
  | `WATCH_PHONE` | Yes | Phone digits only (e.g. `6591076999`) |
  | `WATCH_LID` | No | Pin a `@lid` JID; skips auto-discovery |
  | `WATCH_BROADCAST` | No | Comma-separated `@broadcast` JIDs from the watched contact's broadcast lists |
  | `LOG_LEVEL` | No | Winston log level (default `debug`) |
  | `OBS_HOST/PORT/PASSWORD` | No | OBS WebSocket settings |

- **Never:**
  - Commit `auth_info_baileys/` or `.env` to version control
  - Use `eval` or dynamic `require` with user-provided input
  - Leave a `catch` block empty or comment-only — every caught exception must be logged at `warn` or `error` level with the error message

## Success Criteria

- [ ] `npm run dev` starts without error and prints a QR code for WA login
- [ ] After scanning QR, bot stays connected and logs "WhatsApp connected"
- [ ] Sending a Zoom link from the configured contact → Zoom native app opens
- [ ] If message has multiple Zoom links → the last one is used
- [ ] Sending a non-Zoom message → nothing happens (no crash)
- [ ] Sending a Zoom link from a non-configured contact → nothing happens
- [ ] All events appear in `logs/bot.log` with timestamps
- [ ] `npm test` — all unit tests pass
- [ ] `npx tsx src/index.ts --date yesterday` processes Zoom links from yesterday's messages
- [ ] `npx tsx src/index.ts --date 2026-04-23` processes Zoom links from that specific date onward
- [ ] An invalid `--date` value prints a clear error and exits non-zero
