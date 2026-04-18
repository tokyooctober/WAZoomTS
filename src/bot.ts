import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { logger } from './logger';
import { WATCH_JID, WATCH_PHONE } from './config';
import { extractZoomLink, launchZoom } from './zoomHandler';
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

  // Discovered at runtime from the first @lid message — lives in memory only
  let activeLid = '';

  logger.info(`Starting bot (Baileys v${version.join('.')}), watching: ${WATCH_JID}${activeLid ? ` / ${activeLid}` : ''}`);

  function connect(): void {
    const sock = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
      },
      logger: baileysLogger,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        logger.info('QR code generated — scan with WhatsApp to authenticate');
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'open') {
        logger.info('WhatsApp connected');
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        if (shouldReconnect) {
          logger.warn(`Connection closed (code ${statusCode}) — reconnecting…`);
          connect();
        } else {
          logger.error('Logged out from WhatsApp. Delete auth_info_baileys/ and restart to re-authenticate.');
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      logger.debug(`messages.upsert type=${type} count=${messages.length}`);
      if (type !== 'notify' && type !== 'append') return;

      for (const msg of messages) {
        const fromJid = msg.key.remoteJid ?? '(null)';
        logger.debug(`Incoming msg JID=${fromJid} fromMe=${msg.key.fromMe}`);

        // Auto-discover @lid on first encounter (in-memory only for this session)
        if (fromJid.endsWith('@lid') && !activeLid && !msg.key.fromMe) {
          activeLid = fromJid;
          logger.info(`Auto-discovered LID for ${WATCH_JID}: ${fromJid}`);
        }

        const isWatched = fromJid === WATCH_JID || (activeLid && fromJid === activeLid);
        if (!isWatched) {
          logger.debug(`Skipped (JID mismatch — expected ${WATCH_JID}${activeLid ? ` or ${activeLid}` : ''})`);
          continue;
        }
        // Skip our own sent messages
        if (msg.key.fromMe) {
          logger.debug('Skipped (fromMe)');
          continue;
        }

        // Skip messages that arrived before the bot started (already-read history)
        const msgTime = Number(msg.messageTimestamp ?? 0);
        if (!isUnread(msgTime, botStartTime)) {
          logger.debug(`Skipped (old message ts=${msgTime} botStart=${botStartTime})`);
          continue;
        }

        const text =
          msg.message?.conversation ||
          msg.message?.extendedTextMessage?.text ||
          '';

        if (!text) {
          logger.debug(`Skipped (no text — keys=${Object.keys(msg.message ?? {}).join(',')})`);
          continue;
        }

        logger.info(`Message from ${fromJid}: ${text}`);

        const zoommtgUrl = extractZoomLink(text);
        if (!zoommtgUrl) continue;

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
          await startObsRecording();
        } catch (err) {
          logger.error(`Failed to launch Zoom: ${(err as Error).message}`);
        }
      }
    });
  }

  connect();
}
