jest.mock('dotenv', () => ({ config: jest.fn() }));

describe('config — WATCH_PHONE validation', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...OLD_ENV };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('throws when WATCH_PHONE is missing', () => {
    delete process.env.WATCH_PHONE;
    expect(() => require('../config')).toThrow('Missing required environment variable: WATCH_PHONE');
  });

  it('exports WATCH_JID in Baileys format when WATCH_PHONE is set', () => {
    process.env.WATCH_PHONE = '15551234567';
    const { WATCH_JID } = require('../config');
    expect(WATCH_JID).toBe('15551234567@s.whatsapp.net');
  });
});
