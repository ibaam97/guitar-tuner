export const APPEARANCE_STYLES = ['studio', 'stage', 'paper'] as const;
export type AppearanceStyle = typeof APPEARANCE_STYLES[number];
export const COLOR_MODES = ['system', 'light', 'dark'] as const;
export type ColorMode = typeof COLOR_MODES[number];
export type ResolvedMode = Exclude<ColorMode, 'system'>;

export const STYLE_NAMES: Record<AppearanceStyle, string> = {
  studio: 'Studio', stage: 'Stage', paper: 'Paper',
};

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  text: string;
  textDim: string;
  accent: string;
  onAccent: string;
  selection: string;
  inTune: string;
  close: string;
  far: string;
}

const palettes: Record<AppearanceStyle, Record<ResolvedMode, ThemeColors>> = {
  studio: {
    dark: {
      background: '#101B1A', surface: '#172624', surfaceRaised: '#21332E', border: '#3A5149',
      text: '#EFF7F1', textDim: '#A6BAB0', accent: '#9CE6BB', onAccent: '#10291C',
      selection: '#254535', inTune: '#9CE6BB', close: '#EDC875', far: '#FA9591',
    },
    light: {
      background: '#F1F7F3', surface: '#FFFFFF', surfaceRaised: '#E6EFE8', border: '#BDCEC2',
      text: '#172F27', textDim: '#526B5E', accent: '#226744', onAccent: '#FFFFFF',
      selection: '#DCEEE0', inTune: '#226744', close: '#806000', far: '#AC3337',
    },
  },
  stage: {
    dark: {
      background: '#111212', surface: '#1C1D1C', surfaceRaised: '#282A25', border: '#45473E',
      text: '#FAF7ED', textDim: '#B8BAAD', accent: '#E9C86B', onAccent: '#292310',
      selection: '#403720', inTune: '#A0E5AF', close: '#E9C86B', far: '#FF9B8C',
    },
    light: {
      background: '#FAF7EE', surface: '#FFFFFF', surfaceRaised: '#EEEADB', border: '#CEC7B3',
      text: '#25251E', textDim: '#6C6652', accent: '#775800', onAccent: '#FFFFFF',
      selection: '#F5E9BC', inTune: '#25683C', close: '#775800', far: '#AC3337',
    },
  },
  paper: {
    dark: {
      background: '#211F1B', surface: '#2B2822', surfaceRaised: '#363228', border: '#5A5345',
      text: '#F5EEDF', textDim: '#C2B69E', accent: '#B2D6AF', onAccent: '#202E1E',
      selection: '#354333', inTune: '#B2D6AF', close: '#E4C17D', far: '#F5A29C',
    },
    light: {
      background: '#F8F5ED', surface: '#EEEBE2', surfaceRaised: '#EEEAE0', border: '#CCCAB9',
      text: '#253D4A', textDim: '#596971', accent: '#24745E', onAccent: '#FFFFFF',
      selection: '#E0EBE1', inTune: '#24745E', close: '#806000', far: '#AC3337',
    },
  },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
const rounded = { sm: 8, md: 14, lg: 24, pill: 999 };
const squared = { sm: 6, md: 8, lg: 16, pill: 999 };

export interface Theme {
  style: AppearanceStyle;
  mode: ResolvedMode;
  colors: ThemeColors;
  radius: typeof rounded;
}

function styleThemes(style: AppearanceStyle): Record<ResolvedMode, Theme> {
  const radius = style === 'stage' ? squared : rounded;
  return {
    light: { style, mode: 'light', colors: palettes[style].light, radius },
    dark: { style, mode: 'dark', colors: palettes[style].dark, radius },
  };
}

const themes = { studio: styleThemes('studio'), stage: styleThemes('stage'), paper: styleThemes('paper') };

export function isAppearanceStyle(value: unknown): value is AppearanceStyle {
  return APPEARANCE_STYLES.some((style) => style === value);
}

export function isColorMode(value: unknown): value is ColorMode {
  return COLOR_MODES.some((mode) => mode === value);
}

export function resolveTheme(style: AppearanceStyle, mode: ColorMode, systemMode: ResolvedMode | null): Theme {
  return themes[style][mode === 'system' ? systemMode ?? 'light' : mode];
}

/** Minimum touch target for thumb use. */
export const TOUCH = 48;

export function tabBarStyle(colors: ThemeColors) {
  return { backgroundColor: colors.surface, borderTopColor: colors.border };
}
