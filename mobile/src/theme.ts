/**
 * Fontshare-styled design system for Pesapopote.
 * 
 * Using Fontshare fonts (free for commercial use):
 * - General Sans: robust alternative to Inter, more character
 * - Satoshi: modern geometric sans, versatile for UI
 * 
 * No Inter, no Airbnb color palette. Fresh palette suited for Kenyan fintech.
 * 
 * Constraints (adapted, not copied):
 * - Light background for primary surfaces
 * - 4px grid for spacing
 * - Text contrast ratio >= 4.5:1
 * - Only animate transform + opacity
 */

export const font = {
  /** Body + UI text (Fontshare, Light/Regular/Medium/Bold bundled). */
  family: 'Satoshi',
  /** Display + hero numerals (Fontshare, Medium/Semibold/Bold bundled). */
  display: 'General Sans',
} as const;

// Font weights from Fontshare
export const fontWeights = {
  thin: '100',
  extralight: '200',
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
} as const;

// Color palette - fresh, not Airbnb, suited for Kenyan savings app
// Inspired by Kenyan palette but modernized: safari savanna gold, Nairobi sky blue, tea green
export const lightPalette = {
  surfaceBase: '#FAFAF5', // Light warm white - page background
  surfaceRaised: '#FFFFFF', // Cards, modals, raised surfaces
  surfaceOverlay: '#F5F2EB', // Overlays, tooltips, dropdowns
  textPrimary: '#2D3748', // Headings, body text - dark charcoal for readability
  textSecondary: '#4A5568', // Additional text, muted
  textTertiary: '#718096', // Secondary, muted text
  borderDefault: '#E2E8F0', // Subtle borders, dividers
  borderLight: '#EDF2F7', // Lighter borders
  destructive: '#FC8181', // Error states, delete actions
  destructiveSoft: '#FED7D7',
  warning: '#F6E05E', // Warning states, cautions
  warningSoft: '#FEF9C3',
  accent: '#48BB78', // Primary accent - "GoGreen" savings color
  accentSoft: '#CCFBE4', // Subtle accent background
  gold: '#F6AD55', // Highlight/important - like M-Pesa yellow
  goldSoft: '#FFEAA7',
  sky: '#0EA5E9',
  skySoft: '#E0F2FE',
  kenyablue: '#4299E1', // Kenya connection - trust, used sparingly
};

export const darkPalette = {
  surfaceBase: '#1E293B', // Dark slate - page background
  surfaceRaised: '#0F172A', // Cards, modals
  surfaceOverlay: '#1E293B', // Overlays
  textPrimary: '#F8F9FA', // Headings, body text
  textSecondary: '#CBD5E0', // Additional text
  textTertiary: '#98A2B3', // Secondary, muted text
  borderDefault: '#334155', // Subtle borders
  borderLight: '#4A5568',
  destructive: '#FC8181',
  destructiveSoft: '#742A2A',
  warning: '#F6E05E',
  warningSoft: '#453F1B',
  accent: '#38Bdf8', // Primary accent - sky blue
  accentSoft: '#1E40AF',
  gold: '#F6AD55',
  goldSoft: '#FFEAA7',
  sky: '#38BDF8',
  skySoft: '#0C4A6E',
  kenyablue: '#63B3ED',
};

export type Palette = typeof lightPalette;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

// 4px grid scale
export const grid = {
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 20,
  six: 24,
  seven: 28,
  eight: 32,
  nine: 36,
  ten: 40,
} as const;

export const borderRadius = {
  sm: 11,
  md: 12,
  lg: 13,
  xl: 14,
  pill: 28,
} as const;

export const fontSizes = {
  caption: 10,
  tiny: 11,
  xs: 12,
  sm: 13,
  md: 14,
  base: 15,
  lg: 19,
  xl: 24,
  xxl: 32,
} as const;

export type Token = keyof typeof spacing & keyof typeof borderRadius & keyof typeof fontSizes;