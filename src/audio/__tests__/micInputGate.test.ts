import { isMicWindowMuted, muteMicWindow } from '../micInputGate';

it('gates only frames that overlap a scheduled click window', () => {
  muteMicWindow(100, 150);
  expect(isMicWindowMuted(99)).toBe(false);
  expect(isMicWindowMuted(120)).toBe(true);
  expect(isMicWindowMuted(151)).toBe(false);
});
