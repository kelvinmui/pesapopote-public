import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, Modal, Pressable, StyleSheet, View} from 'react-native';
import type {BottomTabBarProps} from '@react-navigation/bottom-tabs';

import {api} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {kes} from '../data/visual';
import {Icon} from '../Icon';
import type {IconName} from '../icons';
import {color, elevation, font, motion} from '../theme';
import {T, Tile, useBottomPad} from './kit';

const TABS: Record<string, {label: string; icon: IconName}> = {
  Home: {label: 'Home', icon: 'home'},
  Pots: {label: 'Pots', icon: 'pots'},
  Autopilot: {label: 'Autopilot', icon: 'rules'},
  Activity: {label: 'Activity', icon: 'activity'},
};

/** Floating pill tab bar: Home · Pots · [+] · Autopilot · Activity. */
export function TabBar({state, navigation}: BottomTabBarProps) {
  const [sheet, setSheet] = useState(false);
  const go = (route: string, params?: object) => {
    setSheet(false);
    (navigation.getParent() as any).navigate(route, params);
  };
  const items = state.routes.map((route, index) => {
    const tab = TABS[route.name];
    const active = state.index === index;
    return active ? (
      <View key={route.key} accessibilityRole="tab" accessibilityState={{selected: true}} style={styles.active}>
        <Icon name={tab.icon} size={20} color={color.cream} />
        <T style={styles.activeLabel}>{tab.label}</T>
      </View>
    ) : (
      <Pressable
        key={route.key}
        onPress={() => navigation.navigate(route.name)}
        accessibilityRole="tab"
        accessibilityLabel={tab.label}
        style={styles.idle}>
        <Icon name={tab.icon} size={22} color={color.muted} />
      </Pressable>
    );
  });
  items.splice(
    2,
    0,
    <Pressable
      key="plus"
      onPress={() => setSheet(true)}
      accessibilityRole="button"
      accessibilityLabel="Quick actions"
      style={styles.plus}>
      <Icon name="add" size={22} color={color.paper} strokeWidth={2.6} />
    </Pressable>,
  );
  return (
    <>
      <View style={styles.bar}>{items}</View>
      <QuickSheet visible={sheet} onClose={() => setSheet(false)} go={go} />
    </>
  );
}

function QuickSheet({visible, onClose, go}: {visible: boolean; onClose: () => void; go: (route: string, params?: object) => void}) {
  const {state} = useAuth();
  const token = state.status === 'signed-in' ? state.token : null;
  const [wallet, setWallet] = useState<string | null>(null);
  const enter = useRef(new Animated.Value(0)).current;
  const bottom = useBottomPad();

  useEffect(() => {
    if (!visible) {
      return;
    }
    enter.setValue(0);
    Animated.timing(enter, {toValue: 1, duration: motion.sheet, easing: Easing.out(Easing.ease), useNativeDriver: true}).start();
    if (token) {
      api.wallet(token).then(w => setWallet(w.balanceMinor)).catch(() => {});
    }
  }, [visible, enter, token]);

  const actions: {label: string; sub: string; icon: IconName; bg: string; fg: string; on: () => void}[] = [
    {label: 'Add money', sub: 'Top up from your Stellar test wallet', icon: 'deposit', bg: color.mwitu, fg: color.paper, on: () => go('Money', {mode: 'add', destId: 'wallet'})},
    {label: 'Move to a pot', sub: wallet === null ? 'From your wallet' : `KES ${kes(wallet)} waiting in your wallet`, icon: 'move', bg: color.zafarani, fg: color.ink, on: () => go('Money', {mode: 'move'})},
    {label: 'New pot', sub: 'Flexible, Target or Locked', icon: 'pots', bg: color.udongo, fg: color.paper, on: () => go('CreatePot')},
    {label: 'New Autopilot rule', sub: 'Save automatically on every deposit', icon: 'auto', bg: color.bahari, fg: color.paper, on: () => go('CreateRule')},
  ];

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.scrim, {opacity: enter}]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {paddingBottom: bottom, opacity: enter, transform: [{translateY: enter.interpolate({inputRange: [0, 1], outputRange: [40, 0]})}]},
        ]}>
        <View style={styles.handle} />
        <T style={styles.sheetTitle}>What would you like to do?</T>
        {actions.map(a => (
          <Pressable key={a.label} onPress={a.on} accessibilityRole="button" style={styles.action}>
            <Tile icon={a.icon} bg={a.bg} fg={a.fg} size={46} radius={14} iconSize={21} />
            <View style={styles.actionText}>
              <T style={styles.actionLabel}>{a.label}</T>
              <T style={styles.actionSub}>{a.sub}</T>
            </View>
          </Pressable>
        ))}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 26,
    height: 66,
    borderRadius: 33,
    backgroundColor: color.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    ...elevation.tabBar,
  },
  active: {height: 46, paddingHorizontal: 14, borderRadius: 23, backgroundColor: color.ink, flexDirection: 'row', alignItems: 'center', gap: 7},
  activeLabel: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 16, color: color.cream},
  idle: {width: 44, height: 46, alignItems: 'center', justifyContent: 'center'},
  plus: {width: 50, height: 50, borderRadius: 25, backgroundColor: color.udongo, alignItems: 'center', justifyContent: 'center'},
  scrim: {...StyleSheet.absoluteFill, backgroundColor: color.scrim},
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.cream,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 10,
    paddingHorizontal: 16,
  },
  handle: {width: 40, height: 5, borderRadius: 3, backgroundColor: color.track, alignSelf: 'center', marginBottom: 16},
  sheetTitle: {fontFamily: font.display, fontSize: 22, lineHeight: 24, paddingHorizontal: 4, paddingBottom: 12},
  action: {flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: color.paper, marginTop: 8},
  actionText: {flex: 1},
  actionLabel: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 18},
  actionSub: {fontFamily: font.bodyMedium, fontSize: 12.5, lineHeight: 16.25, color: color.muted, marginTop: 2},
});
