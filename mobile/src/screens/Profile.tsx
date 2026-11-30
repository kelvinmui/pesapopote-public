import React, {useCallback, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';

import {api} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {CircleButton, Eyebrow, T, Toggle, useBottomPad, useTopPad} from '../components/kit';
import {Icon} from '../Icon';
import type {IconName} from '../icons';
import type {RootStackParamList} from '../navigation/types';
import {getBool, PREF_BIOMETRICS, PREF_NOTIFICATIONS, setBool} from '../storage/prefs';
import {arch, color, font} from '../theme';
import {showPhone} from './Auth';

function Pref({icon, label, sub, on, onPress}: {icon: IconName; label: string; sub: string; on: boolean; onPress: () => void}) {
  return (
    <View style={[styles.row, styles.prefRow, styles.rowLine]}>
      <Icon name={icon} size={20} />
      <View style={styles.flex}>
        <T style={styles.label}>{label}</T>
        <T style={styles.rowSub}>{sub}</T>
      </View>
      <Toggle on={on} onPress={onPress} label={label} />
    </View>
  );
}

export function ProfileScreen({navigation}: NativeStackScreenProps<RootStackParamList, 'Profile'>) {
  const top = useTopPad();
  const bottom = useBottomPad();
  const {state, signOut} = useAuth();
  const profile = state.status === 'signed-in' ? state.profile : null;
  const token = state.status === 'signed-in' ? state.token : null;
  const [notifications, setNotifications] = useState(true);
  const [biometrics, setBiometrics] = useState(false);
  const [activeRules, setActiveRules] = useState<number | null>(null);

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        setNotifications(await getBool(PREF_NOTIFICATIONS, true));
        setBiometrics(await getBool(PREF_BIOMETRICS, false));
      })();
      if (token) {
        api
          .rules(token)
          .then(r => setActiveRules(r.rules.filter(rule => rule.active).length))
          .catch(() => setActiveRules(null));
      }
    }, [token]),
  );

  const first = profile?.firstName ?? '';
  const last = profile?.lastName ?? '';

  return (
    <ScrollView
      style={styles.screen}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{paddingTop: top, paddingBottom: bottom, paddingHorizontal: 20}}>
      <CircleButton kind="back" onPress={navigation.goBack} style={styles.back} />
      <View style={styles.identity}>
        <View style={[arch(72, 16), styles.avatar]}>
          <T style={styles.initials}>{(first.charAt(0) + last.charAt(0)).toUpperCase()}</T>
        </View>
        <View style={styles.flex}>
          <T style={styles.name}>{`${first} ${last}`.trim()}</T>
          {profile ? <T style={styles.phone}>{showPhone(profile.phone)}</T> : null}
        </View>
      </View>

      <Eyebrow size={10.5} style={styles.group26}>SAVINGS</Eyebrow>
      <Pressable
        onPress={() => navigation.navigate('Tabs', {screen: 'Autopilot'})}
        accessibilityRole="button"
        accessibilityLabel="Autopilot rules"
        style={[styles.row, styles.card]}>
        <Icon name="rules" size={20} />
        <T style={[styles.flex, styles.labelTight]}>Autopilot rules</T>
        {activeRules === null ? null : <T style={styles.value}>{activeRules} on</T>}
      </Pressable>

      <Eyebrow size={10.5} style={styles.group22}>PREFERENCES</Eyebrow>
      <View style={styles.prefs}>
        <Pref
          icon="bell"
          label="Push notifications"
          sub="Auto-saves, unlocks, rule changes"
          on={notifications}
          onPress={() => {
            setNotifications(!notifications);
            void setBool(PREF_NOTIFICATIONS, !notifications);
          }}
        />
        <Pref
          icon="shield"
          label="Biometric unlock"
          sub="Demo setting, stored on this device only"
          on={biometrics}
          onPress={() => {
            setBiometrics(!biometrics);
            void setBool(PREF_BIOMETRICS, !biometrics);
          }}
        />
        <View style={[styles.row, styles.prefRow]}>
          <Icon name="activity" size={20} />
          <T style={[styles.flex, styles.label]}>Language</T>
          <T style={styles.value}>English · Kiswahili touches</T>
        </View>
      </View>

      <Eyebrow size={10.5} style={styles.group22}>VERIFICATION</Eyebrow>
      <View style={[styles.row, styles.card]}>
        <Icon name="verified" size={20} color={color.udongo} />
        <View style={styles.flex}>
          <T style={styles.label}>Identity check</T>
          <T style={[styles.rowSub, styles.kycSub]}>
            Not needed in the Testnet demo. Production would verify you before raising limits.
          </T>
        </View>
      </View>

      <T style={styles.disclaimer}>Testnet demo only. No real or redeemable KES is processed.</T>
      <Pressable onPress={() => void signOut()} accessibilityRole="button" accessibilityLabel="Sign out" style={styles.signOut}>
        <T style={styles.signOutText}>Sign out</T>
      </Pressable>
      <T style={styles.version}>Pesapopote 0.0.1 · Stellar Testnet</T>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  flex: {flex: 1},
  back: {marginTop: 4},
  identity: {flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 22},
  avatar: {width: 72, height: 80, backgroundColor: color.bahari, alignItems: 'center', justifyContent: 'center'},
  initials: {fontFamily: font.display, fontSize: 26, lineHeight: 26, color: color.cream},
  name: {fontFamily: font.display, fontSize: 26, lineHeight: 27.3},
  phone: {fontFamily: font.bodyMedium, fontSize: 14, lineHeight: 14, color: color.muted, marginTop: 8},
  group26: {marginTop: 26, marginBottom: 10},
  group22: {marginTop: 22, marginBottom: 10},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  card: {backgroundColor: color.paper, borderRadius: 20, padding: 14},
  prefs: {backgroundColor: color.paper, borderRadius: 20, paddingVertical: 2, paddingHorizontal: 14},
  prefRow: {paddingVertical: 13},
  rowLine: {borderBottomWidth: 1, borderBottomColor: color.line},
  label: {fontFamily: font.bodyBold, fontSize: 14.5, lineHeight: 17.4},
  labelTight: {fontFamily: font.bodyBold, fontSize: 14.5, lineHeight: 14.5},
  rowSub: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 15.6, color: color.muted},
  kycSub: {lineHeight: 16.8},
  value: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 13, color: color.muted},
  disclaimer: {
    marginTop: 22,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: color.line,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontFamily: font.bodyMedium,
    fontSize: 12.5,
    lineHeight: 18.75,
    color: color.body2,
  },
  signOut: {
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: color.udongo,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  signOutText: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 15, color: color.udongo},
  version: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 12, color: color.muted, textAlign: 'center', marginTop: 16},
});
