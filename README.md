# WaZoomTS

A locally-running TypeScript bot that watches WhatsApp for Zoom meeting links from a configured contact and automatically opens the Zoom native app — and starts OBS recording.

## Requirements

- Windows 10/11
- Node.js 20+
- Zoom desktop app installed
- OBS Studio with WebSocket server enabled (optional — recording is best-effort)

## Setup

**1. Install dependencies**

```
npm install
```

**2. Configure environment**

```
copy .env.example .env
```

Edit `.env` and set your values:

| Variable | Required | Description |
|---|---|---|
| `WATCH_PHONE` | Yes | Phone number to watch, digits only, with country code (e.g. `15551234567`) |
| `OBS_HOST` | No | OBS WebSocket host (default: `localhost`) |
| `OBS_PORT` | No | OBS WebSocket port (default: `4455`) |
| `OBS_PASSWORD` | No | OBS WebSocket password (default: empty) |

## Running

**Development (no compile step)**

```
npm run dev
```

Scan the QR code with WhatsApp on your phone. The bot stays running and watches for Zoom links from the configured contact.

**Production**

```
npm run build
npm start
```

## How It Works

1. Connects to WhatsApp via QR-code auth (session saved to `auth_info_baileys/`)
2. Watches for messages from the phone number set in `WATCH_PHONE`
3. When a Zoom link is detected, converts it to a `zoommtg://` deep link and opens the Zoom app
4. If a message contains multiple Zoom links, the last one wins
5. Each meeting is launched only once per session (duplicate guard)
6. Triggers OBS recording via WebSocket after Zoom launches
7. All events are logged to console and `logs/bot.log`

## Testing

```
npm test
```

Tests cover:

- `extractZoomLink()` — valid links, no link, multiple links (last wins), with/without password
- `isUnread()` — messages before bot start are ignored; messages after are processed
- `isNotLaunched()` — deduplication guard per session
- Config validation — missing `WATCH_PHONE` throws on startup

Tests do **not** require a live WhatsApp session or OBS instance.

## Lint

```
npm run lint
```

## Logs

Logs are written to `logs/bot.log` (rotating, max 5 MB × 3 files) and to the console.

## Gitignored

The following are never committed:

- `auth_info_baileys/` — WhatsApp session credentials
- `logs/` — log output
- `.env` — runtime secrets
