import React, {useCallback, useState} from 'react';
import {ScrollView, StyleSheet, Switch, Text, TouchableOpacity, useColorScheme, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {BadgeCheck, Bell, ChevronRight, Fingerprint, LogOut, ShieldCheck, Zap} from 'lucide-react-native';

import {useAuth} from '../auth/AuthContext';
import {Heading, Notice, Screen, Subtext, TestnetBanner} from '../components/ui';
import {getBool, PREF_BIOMETRICS, PREF_NOTIFICATIONS, setBool} from '../storage/prefs';
import type {RootStackParamList} from '../navigation/types';
import {lightPalette, darkPalette, fontSizes, font, fontWeights, borderRadius, spacing} from '../theme';

export function ProfileScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state, signOut} = useAuth();
  const profile = state.status === 'signed-in' ? state.profile : null;
  const [notifications, setNotifications] = useState(true);
  const [biometrics, setBiometrics] = useState(false);
  const [showKycInfo, setShowKycInfo] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        setNotifications(await getBool(PREF_NOTIFICATIONS, true));
        setBiometrics(await getBool(PREF_BIOMETRICS, false));
      })();
    }, []),
  );

  async function toggleNotifications(value: boolean) {
    setNotifications(value);
    await setBool(PREF_NOTIFICATIONS, value);
  }

  async function toggleBiometrics(value: boolean) {
    setBiometrics(value);
    await setBool(PREF_BIOMETRICS, value);
  }

  const initial = ((profile?.firstName || 'S').charAt(0) + (profile?.lastName?.charAt(0) || '')).toUpperCase();

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text="Profile" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        <View style={[styles.identity, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
          <View style={[styles.avatar, {backgroundColor: palette.accentSoft}]}>
            <Text style={[styles.avatarText, {color: palette.accent}]}>{initial}</Text>
          </View>
          <View style={styles.identityText}>
            <Text style={[styles.name, {color: palette.textPrimary}]}>
              {profile ? `${profile.firstName} ${profile.lastName ?? ''}`.trim() : 'Profile'}
            </Text>
            {profile ? <Text style={[styles.phone, {color: palette.textSecondary}]}>{profile.phone}</Text> : null}
          </View>
        </View>

        <Text style={[styles.group, {color: palette.textSecondary}]}>SAVINGS</Text>
        <View style={[styles.card, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => navigation.navigate('Rules')}
            accessibilityRole="button"
            accessibilityLabel="Savings Rules">
            <View style={styles.linkLeft}>
              <Zap color={palette.accent} size={18} />
              <Text style={[styles.linkText, {color: palette.textPrimary}]}>Savings Rules</Text>
            </View>
            <ChevronRight color={palette.textSecondary} size={18} />
          </TouchableOpacity>
        </View>

        <Text style={[styles.group, {color: palette.textSecondary}]}>PREFERENCES</Text>
        <View style={[styles.card, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
          <View style={styles.switchRow}>
            <View style={styles.linkLeft}>
              <Bell color={palette.accent} size={18} />
              <View>
                <Text style={[styles.linkText, {color: palette.textPrimary}]}>Push notifications</Text>
                <Text style={[styles.linkSub, {color: palette.textSecondary}]}>
                  Automatic savings, unlocks, rule changes
                </Text>
              </View>
            </View>
            <Switch
              value={notifications}
              onValueChange={toggleNotifications}
              accessibilityLabel="Push notifications"
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.switchRow}>
            <View style={styles.linkLeft}>
              <Fingerprint color={palette.accent} size={18} />
              <View>
                <Text style={[styles.linkText, {color: palette.textPrimary}]}>Biometric unlock</Text>
                <Text style={[styles.linkSub, {color: palette.textSecondary}]}>
                  Demo setting, stored on this device only
                </Text>
              </View>
            </View>
            <Switch value={biometrics} onValueChange={toggleBiometrics} accessibilityLabel="Biometric unlock" />
          </View>
        </View>

        <Text style={[styles.group, {color: palette.textSecondary}]}>VERIFICATION</Text>
        <View style={[styles.card, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => setShowKycInfo(value => !value)}
            accessibilityRole="button"
            accessibilityLabel="Verification status">
            <View style={styles.linkLeft}>
              <BadgeCheck color={palette.gold} size={18} />
              <View>
                <Text style={[styles.linkText, {color: palette.textPrimary}]}>Identity verification</Text>
                <Text style={[styles.linkSub, {color: palette.textSecondary}]}>Not verified · demo mode</Text>
              </View>
            </View>
            <ChevronRight color={palette.textSecondary} size={18} />
          </TouchableOpacity>
          {showKycInfo ? (
            <View style={styles.kycInfo}>
              <ShieldCheck color={palette.textSecondary} size={16} />
              <Subtext
                palette={palette}
                text="This is a Testnet demo with play money, so no ID check is needed. A production release would verify you before raising any limits."
              />
            </View>
          ) : null}
        </View>

        <Text style={[styles.group, {color: palette.textSecondary}]}>ABOUT</Text>
        <TestnetBanner palette={palette} />
        <TouchableOpacity
          style={[styles.signOut, {borderColor: palette.borderDefault, backgroundColor: palette.surfaceRaised}]}
          onPress={() => {
            void signOut();
          }}
          accessibilityRole="button"
          accessibilityLabel="Sign out">
          <View style={styles.linkLeft}>
            <LogOut color={palette.destructive} size={18} />
            <Text style={[styles.linkText, {color: palette.destructive}]}>Sign out</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.version}>
          <Subtext palette={palette} text="Pesapopote 0.0.1 · Stellar Testnet" align="center" />
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
  },
  identity: {
    alignItems: 'center',
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
    padding: spacing.lg,
  },
  avatar: {
    alignItems: 'center',
    borderRadius: 30,
    height: 60,
    justifyContent: 'center',
    width: 60,
  },
  avatarText: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.semibold,
  },
  identityText: {
    flex: 1,
  },
  name: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.medium,
  },
  phone: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    marginTop: spacing.xs,
  },
  group: {
    fontFamily: font.family,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
    marginTop: spacing.xl,
  },
  card: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  linkRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  linkLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  linkText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
  },
  linkSub: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    marginTop: 2,
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  divider: {
    height: spacing.md,
  },
  kycInfo: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  signOut: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.md,
    paddingVertical: spacing.md,
  },
  version: {
    marginTop: spacing.lg,
  },
});
