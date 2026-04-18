import { extractZoomLink } from '../zoomHandler';

describe('extractZoomLink', () => {
  it('returns null for messages with no Zoom link', () => {
    expect(extractZoomLink('Hey, what time is the meeting?')).toBeNull();
    expect(extractZoomLink('')).toBeNull();
    expect(extractZoomLink('https://teams.microsoft.com/l/meetup-join/abc')).toBeNull();
  });

  it('extracts a simple Zoom link without password', () => {
    const result = extractZoomLink('Join here: https://zoom.us/j/123456789');
    expect(result).toBe('zoommtg://zoom.us/join?confno=123456789');
  });

  it('extracts a Zoom link with password', () => {
    const result = extractZoomLink('https://zoom.us/j/987654321?pwd=AbcXYZ123');
    expect(result).toBe('zoommtg://zoom.us/join?confno=987654321&pwd=AbcXYZ123');
  });

  it('handles subdomain Zoom URLs (us02web.zoom.us)', () => {
    const result = extractZoomLink('https://us02web.zoom.us/j/111222333?pwd=test999');
    expect(result).toBe('zoommtg://zoom.us/join?confno=111222333&pwd=test999');
  });

  it('returns the LAST link when multiple Zoom links are present', () => {
    const text = [
      'Old meeting: https://zoom.us/j/111111111?pwd=oldPwd',
      'New meeting: https://zoom.us/j/222222222?pwd=newPwd',
    ].join('\n');
    expect(extractZoomLink(text)).toBe('zoommtg://zoom.us/join?confno=222222222&pwd=newPwd');
  });

  it('handles a single link surrounded by other text', () => {
    const text = 'Please join our call at https://zoom.us/j/555000555 — see you there!';
    expect(extractZoomLink(text)).toBe('zoommtg://zoom.us/join?confno=555000555');
  });
});
