import { APPEARANCE_STYLES, isAppearanceStyle, isColorMode, resolveTheme } from '../theme';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

it.each(APPEARANCE_STYLES)('%s supports independent light/dark and live system resolution', (style) => {
  const light = resolveTheme(style, 'light', 'dark');
  const dark = resolveTheme(style, 'dark', 'light');
  expect(light.mode).toBe('light');
  expect(dark.mode).toBe('dark');
  expect(light.colors.background).not.toBe(dark.colors.background);
  expect(resolveTheme(style, 'system', 'light')).toBe(light);
  expect(resolveTheme(style, 'system', 'dark')).toBe(dark);
  expect(resolveTheme(style, 'system', null)).toBe(light);
});

it.each(APPEARANCE_STYLES)('%s has readable text, statuses and selected controls in both modes', (style) => {
  for (const mode of ['light', 'dark'] as const) {
    const { colors } = resolveTheme(style, mode, null);
    for (const background of [colors.background, colors.surface, colors.surfaceRaised, colors.selection]) {
      expect(contrast(colors.text, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.textDim, background)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.accent, colors.selection)).toBeGreaterThanOrEqual(4.5);
    for (const status of [colors.inTune, colors.close, colors.far]) {
      expect(contrast(status, colors.background)).toBeGreaterThanOrEqual(4.5);
    }
  }
});

it('validates stored style and color mode values', () => {
  expect(isAppearanceStyle('studio')).toBe(true);
  expect(isAppearanceStyle('paper')).toBe(true);
  expect(isAppearanceStyle('unknown')).toBe(false);
  expect(isColorMode('system')).toBe(true);
  expect(isColorMode('light')).toBe(true);
  expect(isColorMode(null)).toBe(false);
  expect(isColorMode('automatic')).toBe(false);
});
