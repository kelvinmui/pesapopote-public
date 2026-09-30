import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  type TextStyle,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type {Palette} from '../theme';
import {
  borderRadius,
  font,
  fontSizes,
  fontWeights,
  spacing,
} from '../theme';

import {useSafeAreaInsets} from 'react-native-safe-area-context';

export function Screen({
  palette,
  children,
}: {
  palette: Palette;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: palette.surfaceBase,
          paddingTop: Math.max(insets.top, spacing.lg),
          paddingBottom: Math.max(insets.bottom, spacing.lg),
        },
      ]}>
      {children}
    </View>
  );
}

export function Heading({
  palette,
  text,
  fontSize = fontSizes.xl,
  fontWeight = fontWeights.semibold,
  align = 'left',
}: {
  palette: Palette;
  text: string;
  fontSize?: number;
  fontWeight?: TextStyle['fontWeight'];
  align?: 'left' | 'center';
}) {
  return (
    <Text style={[styles.heading, {color: palette.textPrimary, fontSize, fontWeight, textAlign: align}]}>
      {text}
    </Text>
  );
}

export function Subtext({
  palette,
  text,
  style,
  align = 'left',
}: {
  palette: Palette;
  text: string;
  style?: TextStyle;
  align?: 'left' | 'center';
}) {
  return (
    <Text style={[styles.subtext, {color: palette.textSecondary, textAlign: align}, style]}>{text}</Text>
  );
}

export function Field({
  palette,
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secureTextEntry,
  editable,
}: {
  palette: Palette;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'phone-pad';
  secureTextEntry?: boolean;
  editable?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, {color: palette.textSecondary}]}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          {
            color: palette.textPrimary,
            backgroundColor: palette.surfaceRaised,
            borderColor: palette.borderDefault,
          },
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textTertiary}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        editable={editable}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function PrimaryButton({
  palette,
  title,
  onPress,
  disabled,
  loading,
}: {
  palette: Palette;
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.button, {backgroundColor: palette.accent, opacity: disabled ? 0.5 : 1}]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}>
      {loading ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <Text style={styles.buttonText}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

export function Notice({
  palette,
  text,
  tone,
}: {
  palette: Palette;
  text: string;
  tone: 'info' | 'error' | 'warn';
}) {
  const border =
    tone === 'error' ? palette.destructive : tone === 'warn' ? palette.gold : palette.accent;
  const background =
    tone === 'error' ? palette.destructiveSoft : palette.accentSoft;
  return (
    <View style={[styles.notice, {borderColor: border, backgroundColor: background}]}>
      <Text style={[styles.noticeText, {color: palette.textPrimary}]}>{text}</Text>
    </View>
  );
}

export function TestnetBanner({palette}: {palette: Palette}) {
  return (
    <View
      style={[
        styles.banner,
        {borderColor: palette.borderDefault, backgroundColor: palette.surfaceRaised},
      ]}>
      <Text style={[styles.bannerText, {color: palette.textSecondary}]}>
        Testnet demo only. No real or redeemable KES is processed.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  heading: {
    fontFamily: font.display,
    letterSpacing: -0.5,
  },
  subtext: {
    fontFamily: font.family,
    fontSize: fontSizes.base,
    lineHeight: 22,
    marginTop: spacing.xs,
  },
  field: {
    marginTop: spacing.md,
  },
  label: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 0.4,
    marginBottom: spacing.xs,
  },
  input: {
    fontFamily: font.family,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    fontSize: fontSizes.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  button: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    marginTop: spacing.xl,
    paddingVertical: spacing.lg,
  },
  buttonText: {
    fontFamily: font.family,
    color: '#FFFFFF',
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
  },
  notice: {
    borderLeftWidth: 4,
    borderRadius: borderRadius.md,
    marginTop: spacing.md,
    padding: spacing.md,
  },
  noticeText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    lineHeight: 20,
  },
  banner: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.md,
    padding: spacing.sm,
  },
  bannerText: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    lineHeight: 17,
    textAlign: 'center',
  },
});
