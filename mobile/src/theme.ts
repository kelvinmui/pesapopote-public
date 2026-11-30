/**
 * Pesapopote design system v1 — "Soko".
 * Light only. 1 design px = 1 dp/pt.
 */
export const color = {
  cream: '#F7F1E6',
  paper: '#FFFDF9',
  ink: '#1D1A16',
  muted: '#6B635A',
  body2: '#3B362F',
  line: '#EFE6D6',
  lineStrong: '#E6DCCB',
  track: '#D8CCB8',
  udongo: '#C8492A',
  udongoSoft: '#F6DDD3',
  udongoOnInk: '#E8775A',
  zafarani: '#EFB42F',
  zafaraniSoft: '#FBE8B8',
  bahari: '#2B4ACB',
  mwitu: '#17805A',
  potFill: 'rgba(29,26,22,0.13)',
  scrim: 'rgba(29,26,22,0.45)',
} as const;

/** Pot colour slots. fg = text/icon colour on the jar. */
export const potColors = {
  g: {bg: color.mwitu, fg: color.paper},
  s: {bg: color.zafarani, fg: color.ink},
  t: {bg: color.udongo, fg: color.paper},
  b: {bg: color.bahari, fg: color.paper},
} as const;
export type PotColorKey = keyof typeof potColors;
export const potColorCycle: PotColorKey[] = ['b', 'g', 't', 's'];

/** Register each weight as its own family (react-native-asset). */
export const font = {
  logo: 'BespokeStencil-Extrabold',
  display: 'PilcrowRounded-Bold',
  displaySemi: 'PilcrowRounded-Semibold',
  body: 'Archivo-Regular',
  bodyMedium: 'Archivo-Medium',
  bodySemi: 'Archivo-SemiBold',
  bodyBold: 'Archivo-Bold',
} as const;

export const type = {
  balanceXL: {fontFamily: font.display, fontSize: 62, lineHeight: 62, letterSpacing: -1.9},
  balanceL: {fontFamily: font.display, fontSize: 54, lineHeight: 54, letterSpacing: -1.6},
  h1: {fontFamily: font.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.6},
  h2: {fontFamily: font.display, fontSize: 22, lineHeight: 24, letterSpacing: -0.2},
  amount: {fontFamily: font.display, fontSize: 16, lineHeight: 16},
  kes: {fontFamily: font.display, fontSize: 18, lineHeight: 18, color: color.udongo},
  body: {fontFamily: font.body, fontSize: 15, lineHeight: 22},
  ui: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 17},
  button: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 16},
  caption: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 16, color: color.muted},
  eyebrow: {fontFamily: font.bodyBold, fontSize: 11, lineHeight: 11, letterSpacing: 1.8, color: color.muted},
} as const;

export const space = {xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, gutter: 20} as const;

export const radius = {
  tile: 12,
  banner: 16,
  field: 18,
  card: 22,
  hero: 28,
  sheet: 30,
  pill: 999,
} as const;

/** Arch = jar silhouette. */
export const arch = (width: number, bottom = 22) => ({
  borderTopLeftRadius: width / 2,
  borderTopRightRadius: width / 2,
  borderBottomLeftRadius: bottom,
  borderBottomRightRadius: bottom,
});

export const elevation = {
  tabBar: {shadowColor: color.ink, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: {width: 0, height: 14}, elevation: 12},
  toast: {shadowColor: color.ink, shadowOpacity: 0.5, shadowRadius: 15, shadowOffset: {width: 0, height: 14}, elevation: 14},
} as const;

export const motion = {toggle: 200, sheet: 250, toastHold: 2800, spinner: 800} as const;
