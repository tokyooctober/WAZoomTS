import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { logger } from './logger';
import { WATCH_JID, WATCH_PHONE, WATCH_LID, WATCH_BROADCAST } from './config';
import { extractZoomLink, launchZoom, moveZoomWindowOffScreen } from './zoomHandler';
import { isUnread, isNotLaunched, confnoFromZoommtg } from './messageFilter';
import { startObsRecording } from './obsHandler';
import qrcode from 'qrcode-terminal';

// Suppress Baileys' own internal logger output
import P from 'pino';
const baileysLogger = P({ level: 'silent' });

export async function startBot(): Promise<void> {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
  const { version } = await fetchLatestBaileysVersion();

  // Unix timestamp (seconds) when the bot started — ignore older messages
  const botStartTime = Math.floor(Date.now() / 1000);

  // Track conference IDs already launched this session to avoid duplicates
  const launchedConfnos = new Set<string>();

  // Pinned via WATCH_LID env var, or auto-discovered from first @lid message
  let activeLid = WATCH_LID;

  // Set to true when the process is shutting down to suppress reconnect attempts
  let shuttingDown = false;

  // Holds the active socket so the shutdown handler can close it
  let currentSock: ReturnType<typeof makeWASocket> | undefined;

  logger.debug(`Log level: ${(process.env.LOG_LEVEL || 'debug').trim()}`);
  logger.info(`Starting bot (Baileys v${version.join('.')}), watching: ${WATCH_JID}${activeLid ? ` / ${activeLid}` : ''}`);
  if (WATCH_LID) logger.info(`LID pinned via WATCH_LID: ${WATCH_LID}`);

  function connect(): void {
    const sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
      },
      logger: baileysLogger,
      // Required: allows Baileys to respond to WA message retry requests;
      // without this, decryption failures silently drop messages.
      getMessage: async () => undefined,
    });

    currentSock = sock;

    // Diagnostic: log every event type the socket emits
    sock.ev.process((events) => {
      const keys = Object.keys(events);
      if (keys.length) logger.debug(`WA events: ${keys.join(', ')}`);
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        logger.info('QR code generated — scan with WhatsApp to authenticate');
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'open') {
        logger.info('WhatsApp connected');
        if (!activeLid) {
          try {
            const result = await sock.onWhatsApp(WATCH_PHONE);
            const lid = result?.[0]?.lid;
            if (lid) {
              activeLid = String(lid);
              logger.info(`LID resolved via onWhatsApp: ${activeLid}`);
            } else {
              logger.info('onWhatsApp returned no LID — will fall back to message-based discovery');
            }
          } catch (err) {
            logger.warn(`onWhatsApp lookup failed: ${(err as Error).message} — will fall back to message-based discovery`);
          }
        }
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode as DisconnectReason | undefined;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        if (shuttingDown) {
          logger.info('Connection closed — shutdown complete');
        } else if (shouldReconnect) {
          logger.warn(`Connection closed (code ${statusCode}) — reconnecting…`);
          connect();
        } else {
          logger.error('Logged out from WhatsApp. Delete auth_info_baileys/ and restart to re-authenticate.');
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      logger.debug(`messages.recv type=${type} count=${messages.length}`);
      if (type !== 'notify' && type !== 'append') {
        logger.debug(`messages.recv skipped — unexpected type=${String(type)}`);
        return;
      }

      for (const msg of messages) {
        const fromJid = msg.key.remoteJid ?? '(null)';
        // Unwrap ephemeral/viewOnce outer shells before extracting text
        const innerMsg =
          msg.message?.ephemeralMessage?.message ??
          msg.message?.viewOnceMessage?.message ??
          null;
        const rawText =
          msg.message?.conversation ||
          msg.message?.extendedTextMessage?.text ||
          innerMsg?.conversation ||
          innerMsg?.extendedTextMessage?.text ||
          msg.message?.imageMessage?.caption ||
          msg.message?.videoMessage?.caption ||
          msg.message?.documentMessage?.caption ||
          '';
        logger.info(`Incoming msg JID=${fromJid} fromMe=${msg.key.fromMe} text="${rawText}"`);

        // Fallback: discover @lid from first inbound message if onWhatsApp lookup didn't resolve it
        if (fromJid.endsWith('@lid') && !activeLid && !msg.key.fromMe) {
          activeLid = fromJid;
          logger.info(`LID discovered from message: ${fromJid} — set WATCH_LID=${fromJid} in .env to pin this permanently`);
        } else if (fromJid.endsWith('@lid') && activeLid && fromJid !== activeLid && !msg.key.fromMe) {
          logger.debug(`Seen different @lid ${fromJid} (active: ${activeLid})`);
        }

        // For broadcast messages the sender should be in msg.key.participant.
        // However, for private broadcast lists Baileys may set participant to the
        // broadcast JID itself — in that case fall back to fromJid so WATCH_BROADCAST matching works.
        const isBroadcastJid = fromJid.endsWith('@broadcast');
        const participantJid = isBroadcastJid ? (msg.key.participant ?? '') : '';
        const senderJid = isBroadcastJid
          ? (participantJid && !participantJid.endsWith('@broadcast') ? participantJid : fromJid)
          : fromJid;
        const isWatched =
          senderJid === WATCH_JID ||
          (activeLid && senderJid === activeLid) ||
          WATCH_BROADCAST.includes(fromJid);
        if (!isWatched) {
          logger.info(`Skipped (JID mismatch — got ${senderJid}${senderJid !== fromJid ? ` via ${fromJid}` : ''}, expected ${WATCH_JID}${activeLid ? ` or ${activeLid}` : ' (no LID yet)'})`);
          continue;
        }
        // Skip our own sent messages
        if (msg.key.fromMe) {
          logger.info('Skipped (fromMe)');
          continue;
        }

        // Skip messages that arrived before the bot started (already-read history)
        const msgTime = Number(msg.messageTimestamp ?? 0);
        if (!isUnread(msgTime, botStartTime)) {
          logger.info(`Skipped (old message ts=${msgTime} botStart=${botStartTime})`);
          continue;
        }

        const text = rawText;

        if (!text) {
          logger.info(`Message from ${fromJid}: [no text — type=${Object.keys(msg.message ?? {}).join(',')}]`);
          continue;
        }

        logger.info(`Message from ${fromJid}: ${text}`);

        const zoommtgUrl = extractZoomLink(text);
        if (!zoommtgUrl) {
          logger.info(`No Zoom link in watched message — text="${text}"`);
          continue;
        }

        // Skip if this meeting was already launched this session
        const confno = confnoFromZoommtg(zoommtgUrl) ?? zoommtgUrl;
        if (!isNotLaunched(confno, launchedConfnos)) {
          logger.info(`Skipping already-launched meeting ${confno}`);
          continue;
        }

        logger.info(`Zoom link detected: ${zoommtgUrl}`);

        try {
          await launchZoom(zoommtgUrl);
          launchedConfnos.add(confno);
          logger.info(`Zoom launched: ${zoommtgUrl}`);
          await Promise.all([
            moveZoomWindowOffScreen().catch((err: Error) =>
              logger.warn(`Failed to move Zoom window: ${err.message}`)
            ),
            startObsRecording(),
          ]);
        } catch (err) {
          logger.error(`Failed to launch Zoom: ${(err as Error).message}`);
        }
      }
    });
  }

  function shutdown(signal: string): void {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received — shutting down`);
    try {
      currentSock?.end(undefined);
    } catch (err) {
      logger.warn(`Error closing socket during shutdown: ${(err as Error).message}`);
    }
    // Give saveCreds a moment to flush before exiting
    setTimeout(() => process.exit(0), 500);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  connect();
}
