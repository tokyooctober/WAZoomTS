import { isUnread, isNotLaunched, confnoFromZoommtg } from '../messageFilter';

const BOT_START = 1000; // arbitrary epoch second for tests

describe('isUnread — message timestamp vs bot start time', () => {
  it('does NOT launch a Zoom link from a read (pre-start) message', () => {
    expect(isUnread(BOT_START - 1, BOT_START)).toBe(false);
    expect(isUnread(0, BOT_START)).toBe(false);
  });

  it('DOES launch a Zoom link from an unread (post-start) message', () => {
    expect(isUnread(BOT_START, BOT_START)).toBe(true);
    expect(isUnread(BOT_START + 60, BOT_START)).toBe(true);
  });
});

describe('isNotLaunched — deduplication guard', () => {
  it('allows a confno that has not been launched yet', () => {
    const launched = new Set<string>();
    expect(isNotLaunched('123456789', launched)).toBe(true);
  });

  it('blocks a confno that was already launched this session', () => {
    const launched = new Set(['123456789']);
    expect(isNotLaunched('123456789', launched)).toBe(false);
  });

  it('allows a different confno even when others were launched', () => {
    const launched = new Set(['111111111']);
    expect(isNotLaunched('999999999', launched)).toBe(true);
  });
});

describe('confnoFromZoommtg', () => {
  it('extracts confno from a zoommtg URL', () => {
    expect(confnoFromZoommtg('zoommtg://zoom.us/join?confno=123456789&pwd=abc')).toBe('123456789');
    expect(confnoFromZoommtg('zoommtg://zoom.us/join?confno=987654321')).toBe('987654321');
  });

  it('returns null for malformed URLs', () => {
    expect(confnoFromZoommtg('zoommtg://zoom.us/join')).toBeNull();
  });
});
