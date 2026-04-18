import { startObsRecording } from '../obsHandler';
import { OBS_HOST, OBS_PORT, OBS_PASSWORD } from '../config';

const mockConnect = jest.fn();
const mockCall = jest.fn();
const mockDisconnect = jest.fn();

jest.mock('obs-websocket-js', () => {
  return jest.fn().mockImplementation(() => ({
    connect: mockConnect,
    call: mockCall,
    disconnect: mockDisconnect,
  }));
});

beforeEach(() => {
  jest.clearAllMocks();
  mockDisconnect.mockResolvedValue(undefined);
});

describe('startObsRecording', () => {
  it('connects, calls StartRecord, then disconnects', async () => {
    mockConnect.mockResolvedValue(undefined);
    mockCall.mockResolvedValue(undefined);

    await startObsRecording();

    expect(mockConnect).toHaveBeenCalledWith(
      `ws://${OBS_HOST}:${OBS_PORT}`,
      OBS_PASSWORD || undefined,
    );
    expect(mockCall).toHaveBeenCalledWith('StartRecord');
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it('does not throw when OBS is unreachable — recording is best-effort', async () => {
    mockConnect.mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(startObsRecording()).resolves.toBeUndefined();
    expect(mockCall).not.toHaveBeenCalled();
  });

  it('disconnects even when StartRecord fails', async () => {
    mockConnect.mockResolvedValue(undefined);
    mockCall.mockRejectedValue(new Error('not recording'));

    await startObsRecording();

    expect(mockDisconnect).toHaveBeenCalled();
  });
});
