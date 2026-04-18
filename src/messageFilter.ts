/**
 * Returns true if the message timestamp is >= botStartTime,
 * meaning it arrived after the bot connected (i.e. unread).
 */
export function isUnread(msgTimestamp: number, botStartTime: number): boolean {
  return msgTimestamp >= botStartTime;
}

/**
 * Returns true if the confno has NOT been launched yet this session.
 */
export function isNotLaunched(confno: string, launchedConfnos: Set<string>): boolean {
  return !launchedConfnos.has(confno);
}

/**
 * Extracts the conference number from a zoommtg:// URL.
 * Returns null if not found.
 */
export function confnoFromZoommtg(zoommtgUrl: string): string | null {
  return zoommtgUrl.match(/confno=(\d+)/)?.[1] ?? null;
}
