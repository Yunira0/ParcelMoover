// The dashboard's design tokens (client/src/styles/tokens.css), copied so this
// app can be deleted without touching the dashboard. Greys and borders are a step
// darker than the web so they stay readable outdoors in sunlight.
export const colors = {
  primary: '#F26522',
  primaryText: '#C2511B',
  primarySoft: 'rgba(242, 101, 34, 0.06)',
  // Selected states: orange invert fill, orange border, orange text.
  primaryInvert: '#FDE3D7',
  background: '#F3F4F6',
  surface: '#FFFFFF',
  elevated: '#E5E7EB',
  border: '#9CA3AF',
  text: '#030712',
  muted: '#374151',
};

export type Tone = 'success' | 'warning' | 'info' | 'danger' | 'neutral';

export const tones: Record<Tone, { background: string; text: string }> = {
  success: { background: 'rgba(21, 128, 61, 0.1)', text: '#15803D' },
  warning: { background: 'rgba(133, 77, 14, 0.1)', text: '#854D0E' },
  info: { background: 'rgba(29, 78, 216, 0.1)', text: '#1D4ED8' },
  danger: { background: 'rgba(153, 27, 27, 0.1)', text: '#991B1B' },
  neutral: { background: 'rgba(55, 65, 81, 0.1)', text: '#374151' },
};

// The rounded layout from the vendor app design: 12 for fields, buttons and notices, 16 for cards.
export const radius = { small: 12, medium: 16 };

// Keeps cards at a readable width on tablets; phones just fill the screen.
export const page = { alignSelf: 'center', maxWidth: 720, width: '100%' } as const;

// Bottom padding for tab screens, so the last row clears the tab bar.
export const tabClearance = 24;
