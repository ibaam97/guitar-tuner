import { median, parseCalibration } from '../calibration';

describe('practice calibration schema', () => {
  it('restores valid values and rejects unsupported versions', () => {
    expect(parseCalibration({ schemaVersion: 1, offsetMs: -24, calibratedAtMs: null }).offsetMs).toBe(-24);
    expect(() => parseCalibration({ schemaVersion: 2, offsetMs: 0, calibratedAtMs: null })).toThrow(
      'Unsupported practice calibration schema',
    );
  });

  it('uses the median so one late tap does not skew a calibration', () => {
    expect(median([-12, -9, -6, 250])).toBe(-7.5);
  });
});
