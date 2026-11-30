import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg, {Path} from 'react-native-svg';

import type {Activity} from '../api/client';
import {activityVisual} from '../data/visual';
import {ANDROID_BACK, Icon} from '../Icon';
import {ICONS, type IconName} from '../icons';
import {arch, color, elevation, font, motion} from '../theme';

/**
 * The prototype pads every screen 52 from the top: a 50pt status bar plus 2.
 * On a real device the status bar height comes from the safe area.
 */
export function useTopPad(): number {
  return useSafeAreaInsets().top + 2;
}

/** Prototype screens end 40 above the frame bottom (home indicator included). */
export function useBottomPad(): number {
  return Math.max(40, useSafeAreaInsets().bottom + 6);
}

/** Space a tab screen leaves under its content so the floating bar never covers it. */
export const TAB_SCREEN_BOTTOM = 130;

export function T({style, ...rest}: React.ComponentProps<typeof Text>) {
  return <Text allowFontScaling={false} {...rest} style={[styles.text, style]} />;
}

/** 44×44 round button: back (platform arrow), close or edit. */
export function CircleButton({
  kind,
  onPress,
  bg = color.paper,
  fg = color.ink,
  style,
}: {
  kind: 'back' | 'close' | 'edit';
  onPress: () => void;
  bg?: string;
  fg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const d = kind === 'back' ? (Platform.OS === 'android' ? ANDROID_BACK : ICONS.back) : ICONS[kind];
  const size = kind === 'back' ? 20 : 18;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={kind === 'back' ? 'Back' : kind === 'close' ? 'Close' : 'Edit'}
      style={[styles.circle, {backgroundColor: bg}, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d={d}
          stroke={fg}
          strokeWidth={kind === 'edit' ? 2.2 : kind === 'close' ? 2.4 : 2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Pressable>
  );
}

/**
 * Primary ink pill, 58 high. `arrow` adds the terracotta chevron circle and
 * left-aligns the label; without it the label is centred. Disabled stays
 * rendered at reduced opacity and ignores taps.
 */
export function Cta({
  label,
  onPress,
  arrow,
  disabled,
  dim = 0.4,
  style,
}: {
  label: string;
  onPress: () => void;
  arrow?: boolean;
  disabled?: boolean;
  dim?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled: !!disabled}}
      style={[styles.cta, arrow ? styles.ctaArrow : styles.ctaCentre, {opacity: disabled ? dim : 1}, style]}>
      <T style={styles.ctaText}>{label}</T>
      {arrow ? (
        <View style={styles.ctaDot}>
          <Icon name="chevron" size={18} color={color.cream} strokeWidth={2.4} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Square icon tile (40, radius 12 by default). */
export function Tile({
  icon,
  bg,
  fg,
  size = 40,
  radius = 12,
  iconSize = 19,
}: {
  icon: IconName;
  bg: string;
  fg: string;
  size?: number;
  radius?: number;
  iconSize?: number;
}) {
  return (
    <View style={[styles.centre, {width: size, height: size, borderRadius: radius, backgroundColor: bg}]}>
      <Icon name={icon} size={iconSize} color={fg} />
    </View>
  );
}

/** Arch-shaped icon tile (jar silhouette), e.g. 50×56 with bottom radius 12. */
export function ArchTile({
  icon,
  bg,
  fg,
  width,
  height,
  bottom = 12,
  iconSize = 24,
}: {
  icon: IconName;
  bg: string;
  fg: string;
  width: number;
  height: number;
  bottom?: number;
  iconSize?: number;
}) {
  return (
    <View style={[styles.centre, arch(width, bottom), {width, height, backgroundColor: bg}]}>
      <Icon name={icon} size={iconSize} color={fg} />
    </View>
  );
}

/** 46×28 switch; the 22 knob slides 3 → 21 over 200ms. */
export function Toggle({on, onPress, label}: {on: boolean; onPress: () => void; label?: string}) {
  const x = useRef(new Animated.Value(on ? 21 : 3)).current;
  useEffect(() => {
    Animated.timing(x, {toValue: on ? 21 : 3, duration: motion.toggle, useNativeDriver: true}).start();
  }, [on, x]);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{checked: on}}
      style={[styles.toggle, {backgroundColor: on ? color.mwitu : color.track}]}>
      <Animated.View style={[styles.knob, {transform: [{translateX: x}]}]} />
    </Pressable>
  );
}

/** Selectable pill chip: ink when on, paper when off. */
export function Chip({
  label,
  on,
  onPress,
  icon,
  height = 40,
  style,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  icon?: IconName;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const fg = on ? color.cream : color.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{selected: on}}
      style={[
        styles.chip,
        {height, borderRadius: height / 2, backgroundColor: on ? color.ink : color.paper},
        icon ? styles.chipWithIcon : null,
        style,
      ]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <T style={[styles.chipText, {color: fg}]}>{label}</T>
    </Pressable>
  );
}

/** "KES" prefix in terracotta, top-aligned beside a large Pilcrow number. */
export function Amount({
  value,
  size,
  prefixSize = 18,
  prefixTop = 9,
  prefixColor = color.udongo,
  textColor = color.ink,
  prefixOpacity = 1,
  style,
}: {
  value: string;
  size: number;
  prefixSize?: number;
  prefixTop?: number;
  prefixColor?: string;
  textColor?: string;
  prefixOpacity?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.amount, style]}>
      <T
        style={{
          fontFamily: font.display,
          fontSize: prefixSize,
          lineHeight: prefixSize,
          color: prefixColor,
          marginTop: prefixTop,
          opacity: prefixOpacity,
        }}>
        KES
      </T>
      <T
        numberOfLines={1}
        style={{fontFamily: font.display, fontSize: size, lineHeight: size, letterSpacing: -0.03 * size, color: textColor}}>
        {value}
      </T>
    </View>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'] as const;

/** Applies one keypad press to a whole-KES digit string (max 7 digits, no leading zeros). */
export function pressKey(amount: string, key: string): string {
  if (key === 'del') {
    return amount.slice(0, -1);
  }
  const next = (amount + key).replace(/^0+/, '');
  return next.length > 7 ? amount : next;
}

/** Custom 3×4 keypad: 1–9, 00, 0, ⌫. */
export function Keypad({onKey}: {onKey: (key: string) => void}) {
  return (
    <View style={styles.keypad}>
      {KEYS.map(k => (
        <Pressable
          key={k}
          onPress={() => onKey(k)}
          accessibilityRole="button"
          accessibilityLabel={k === 'del' ? 'Delete' : k}
          style={({pressed}) => [styles.key, pressed ? styles.keyPressed : null]}>
          <T style={styles.keyText}>{k === 'del' ? '⌫' : k}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Full-screen Processing state: 56 spinner, terracotta head, 0.8s per turn. */
export function Processing({title, subtitle}: {title: string; subtitle: string}) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {toValue: 1, duration: motion.spinner, easing: Easing.linear, useNativeDriver: true}),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  return (
    <View style={styles.processing}>
      <Animated.View
        style={[
          styles.spinner,
          {transform: [{rotate: spin.interpolate({inputRange: [0, 1], outputRange: ['0deg', '360deg']})}]},
        ]}
      />
      <T style={styles.processingTitle}>{title}</T>
      <T style={styles.processingSub}>{subtitle}</T>
    </View>
  );
}

/**
 * Full-screen Done state: 120×150 arch with a check and a saffron coin,
 * eyebrow, title, body, optional extra (e.g. the Autopilot banner), two buttons.
 * `tone="out"` draws the arch in ink (withdrawals).
 */
export function Done({
  tone = 'in',
  eyebrow = 'HONGERA!',
  title,
  body,
  extra,
  secondary,
  primary,
}: {
  tone?: 'in' | 'out';
  eyebrow?: string;
  title: string;
  body: string;
  extra?: React.ReactNode;
  secondary: {label: string; onPress: () => void};
  primary: {label: string; onPress: () => void};
}) {
  const top = useTopPad();
  const bottom = useBottomPad();
  const tint = tone === 'in' ? color.mwitu : color.ink;
  return (
    <View style={[styles.done, {paddingTop: top, paddingBottom: bottom}]}>
      <View style={styles.doneBody}>
        <View style={[styles.centre, arch(120), {width: 120, height: 150, backgroundColor: tint}]}>
          <View style={styles.doneCoin} />
          <Svg width={52} height={52} viewBox="0 0 24 24">
            <Path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke={color.paper}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </View>
        <T style={[styles.doneEyebrow, {color: tint}]}>{eyebrow}</T>
        <T style={styles.doneTitle}>{title}</T>
        <T style={styles.doneText}>{body}</T>
        {extra}
      </View>
      <View style={styles.doneButtons}>
        <Pressable onPress={secondary.onPress} accessibilityRole="button" style={[styles.doneBtn, styles.doneBtnLight]}>
          <T style={styles.doneBtnText}>{secondary.label}</T>
        </Pressable>
        <Pressable onPress={primary.onPress} accessibilityRole="button" style={[styles.doneBtn, styles.doneBtnDark]}>
          <T numberOfLines={1} style={[styles.doneBtnText, {color: color.cream}]}>
            {primary.label}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/** Saffron Autopilot banner used on amount, review and done steps. */
export function AutoBanner({text, radius = 12, style}: {text: string; radius?: number; style?: StyleProp<ViewStyle>}) {
  return (
    <View style={[styles.autoBanner, {borderRadius: radius}, style]}>
      <Icon name="auto" size={16} color={color.ink} />
      <T style={styles.autoBannerText}>{text}</T>
    </View>
  );
}

/** One activity row: tile, title, subline, amount. `sub` overrides the default "pot · time". */
export function ActivityRow({
  activity,
  onPress,
  sub,
  last,
  padding = 11,
}: {
  activity: Activity;
  onPress: () => void;
  sub?: string;
  last?: boolean;
  padding?: number;
}) {
  const v = activityVisual(activity);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.row, {paddingVertical: padding}, last ? null : styles.rowLine]}>
      <Tile icon={v.icon} bg={v.bg} fg={v.fg} />
      <View style={styles.rowText}>
        <T style={styles.rowTitle}>{v.title}</T>
        <T numberOfLines={1} style={styles.rowSub}>
          {sub ?? v.sub}
        </T>
      </View>
      <T style={[styles.rowAmount, {color: v.amtColor}]}>{v.amt}</T>
    </Pressable>
  );
}

/** Eyebrow caps label, Archivo 700 with wide tracking. */
export function Eyebrow({
  children,
  size = 11,
  tracking = 0.16,
  style,
}: {
  children: React.ReactNode;
  size?: number;
  tracking?: number;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <T
      style={[
        {fontFamily: font.bodyBold, fontSize: size, lineHeight: size, letterSpacing: size * tracking, color: color.muted},
        style,
      ]}>
      {children}
    </T>
  );
}

const ToastContext = createContext<(message: string) => void>(() => {});

/** `const toast = useToast(); toast('Rule paused.')` — ink card 58 from the top, hides after 2.8s. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({children}: {children: React.ReactNode}) {
  const [message, setMessage] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enter = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();

  const show = useCallback(
    (next: string) => {
      clearTimeout(timer.current);
      setMessage(next);
      enter.setValue(0);
      Animated.timing(enter, {toValue: 1, duration: 200, easing: Easing.out(Easing.ease), useNativeDriver: true}).start();
      timer.current = setTimeout(() => setMessage(''), motion.toastHold);
    },
    [enter],
  );
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {message ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            {
              top: insets.top + 8,
              opacity: enter,
              transform: [{translateY: enter.interpolate({inputRange: [0, 1], outputRange: [40, 0]})}],
            },
          ]}>
          <T style={styles.toastText}>{message}</T>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  text: {color: color.ink, fontFamily: font.body, includeFontPadding: false},
  centre: {alignItems: 'center', justifyContent: 'center'},
  circle: {width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center'},
  cta: {height: 58, borderRadius: 29, backgroundColor: color.ink, flexDirection: 'row', alignItems: 'center'},
  ctaArrow: {justifyContent: 'space-between', paddingLeft: 24, paddingRight: 8},
  ctaCentre: {justifyContent: 'center'},
  ctaText: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 20, color: color.cream},
  ctaDot: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: color.udongo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggle: {width: 46, height: 28, borderRadius: 14, justifyContent: 'center'},
  knob: {width: 22, height: 22, borderRadius: 11, backgroundColor: color.paper},
  chip: {paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8},
  chipWithIcon: {paddingLeft: 10},
  chipText: {fontFamily: font.bodyBold, fontSize: 13.5, lineHeight: 17},
  amount: {flexDirection: 'row', alignItems: 'flex-start', gap: 6},
  keypad: {flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, paddingTop: 12, rowGap: 4},
  key: {width: '33.333%', height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center'},
  keyPressed: {backgroundColor: color.line},
  keyText: {fontFamily: font.display, fontSize: 24, lineHeight: 28},
  processing: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 40, backgroundColor: color.cream},
  spinner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4,
    borderColor: color.line,
    borderTopColor: color.udongo,
  },
  processingTitle: {fontFamily: font.display, fontSize: 24, lineHeight: 26.4, textAlign: 'center'},
  processingSub: {fontFamily: font.bodyMedium, fontSize: 13.5, lineHeight: 20.25, color: color.muted, textAlign: 'center'},
  done: {flex: 1, paddingHorizontal: 20, backgroundColor: color.cream},
  doneBody: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  doneCoin: {position: 'absolute', top: -22, width: 30, height: 30, borderRadius: 15, backgroundColor: color.zafarani},
  doneEyebrow: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 14, letterSpacing: 2.24, marginTop: 28},
  doneTitle: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 35.7,
    letterSpacing: -0.68,
    marginTop: 10,
    textAlign: 'center',
  },
  doneText: {
    fontFamily: font.bodyMedium,
    fontSize: 14.5,
    lineHeight: 21.75,
    color: color.muted,
    marginTop: 10,
    textAlign: 'center',
  },
  doneButtons: {flexDirection: 'row', gap: 8},
  doneBtn: {flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12},
  doneBtnLight: {backgroundColor: color.paper},
  doneBtnDark: {backgroundColor: color.ink},
  doneBtnText: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 19},
  autoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: color.zafaraniSoft,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  autoBannerText: {fontFamily: font.bodySemi, fontSize: 12.5, lineHeight: 16.25, flexShrink: 1},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  rowLine: {borderBottomWidth: 1, borderBottomColor: color.line},
  rowText: {flex: 1, minWidth: 0},
  rowTitle: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 16.8},
  rowSub: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 15.6, color: color.muted},
  rowAmount: {fontFamily: font.display, fontSize: 16, lineHeight: 18},
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: color.ink,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 16,
    ...elevation.toast,
  },
  toastText: {fontFamily: font.bodySemi, fontSize: 13.5, lineHeight: 18.9, color: color.cream},
});
