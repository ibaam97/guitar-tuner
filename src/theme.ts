export const colors = {
  background: '#0E0F13',
  surface: '#181A21',
  surfaceRaised: '#232633',
  border: '#2E3240',
  text: '#F2F3F5',
  textDim: '#8A8F9C',
  accent: '#5B8CFF',
  inTune: '#3DDC84',
  close: '#FFB020',
  far: '#FF5A5F',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

/** Minimum touch target for thumb use. */
export const TOUCH = 48;
