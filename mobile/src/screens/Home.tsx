import React, {useCallback, useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StyleSheet, View} from 'react-native';
import {type CompositeNavigationProp, useFocusEffect, useNavigation} from '@react-navigation/native';
import type {BottomTabNavigationProp} from '@react-navigation/bottom-tabs';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {api, ApiError, type Activity, type Pot, type SavingsRule} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {Jar} from '../components/Jar';
import {ActivityRow, Amount, Eyebrow, T, TAB_SCREEN_BOTTOM, Tile, useTopPad} from '../components/kit';
import {kes, potVisual, ruleVisual} from '../data/visual';
import {Icon} from '../Icon';
import type {IconName} from '../icons';
import type {RootStackParamList, TabsParamList} from '../navigation/types';
import {getPref, lastSeenKey} from '../storage/prefs';
import {arch, color, font} from '../theme';
import {unreadIds} from './Notifications';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<TabsParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

function greeting(hour = new Date().getHours()): string {
  return hour < 12 ? 'Habari za asubuhi' : hour < 16 ? 'Habari za mchana' : hour < 19 ? 'Habari za jioni' : 'Habari za usiku';
}

function Pill({label, icon, dark, onPress}: {label: string; icon: IconName; dark?: boolean; onPress: () => void}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.pill, dark ? styles.pillDark : null]}>
      <Icon name={icon} size={16} color={dark ? color.cream : color.ink} strokeWidth={dark ? 2.6 : 2.4} />
      <T style={[styles.pillText, dark ? {color: color.cream} : null]}>{label}</T>
    </Pressable>
  );
}

export function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const {state} = useAuth();
  const top = useTopPad();
  const [pots, setPots] = useState<Pot[]>([]);
  const [total, setTotal] = useState('0');
  const [wallet, setWallet] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [rules, setRules] = useState<SavingsRule[]>([]);
  const [recent, setRecent] = useState<Activity[]>([]);
  const [hasUnread, setHasUnread] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const [potResult, activityResult, ruleResult, insights, walletResult] = await Promise.all([
        api.pots(state.token),
        api.activity(state.token),
        api.rules(state.token),
        api.insights(state.token).catch(() => null),
        api.wallet(state.token).catch(() => null),
      ]);
      setPots(potResult.pots);
      setTotal(potResult.totalBalanceMinor);
      setRules(ruleResult.rules);
      setRecent(activityResult.activities.slice(0, 3));
      setStreak(insights?.streakWeeks ?? 0);
      setWallet(walletResult?.balanceMinor ?? null);
      const seen = await getPref(lastSeenKey(state.profile.id));
      setHasUnread(unreadIds(activityResult.activities, seen).size > 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your pots.');
    } finally {
      setRefreshing(false);
    }
  }, [state]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const profile = state.status === 'signed-in' ? state.profile : null;
  const initials = ((profile?.firstName ?? '').charAt(0) + (profile?.lastName ?? '').charAt(0)).toUpperCase();
  const active = rules.filter(r => r.active);
  const pctRule = active.find(r => r.kind === 'PERCENTAGE');
  const autoLine = pctRule
    ? `${ruleVisual(pctRule).title.replace('Save ', '')} → ${pctRule.destinationName}`
    : 'No percentage rule on';
  const openMove = () => navigation.navigate('Money', {mode: 'move'});

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top, paddingBottom: TAB_SCREEN_BOTTOM}}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={color.muted} />}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <T style={styles.greeting}>{greeting()}</T>
          <T numberOfLines={1} style={styles.name}>
            {profile?.firstName}
          </T>
        </View>
        <View style={styles.headerButtons}>
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            accessibilityRole="button"
            accessibilityLabel={hasUnread ? 'Notifications, unread' : 'Notifications'}
            style={[styles.round, {backgroundColor: color.paper}]}>
            <Icon name="bell" size={21} />
            {hasUnread ? <View style={styles.dot} /> : null}
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('Profile')}
            accessibilityRole="button"
            accessibilityLabel="Profile"
            style={[styles.round, {backgroundColor: color.bahari}]}>
            <T style={styles.initials}>{initials}</T>
          </Pressable>
        </View>
      </View>

      <View style={styles.totals}>
        <Eyebrow tracking={0.18}>TOTAL SAVINGS</Eyebrow>
        <Amount value={kes(total)} size={60} style={styles.total} />
        <View style={styles.segs}>
          {pots.map(p => (
            <View
              key={p.id}
              style={[styles.seg, {flex: Math.max(1, Number(p.balanceMinor)), backgroundColor: potVisual(p).bg}]}
            />
          ))}
        </View>
        <View style={styles.walletRow}>
          <Pressable onPress={openMove} hitSlop={12} accessibilityRole="button" accessibilityLabel="Sort wallet money into pots">
            <T style={styles.walletText}>
              Wallet · KES {kes(wallet)} unsorted <T style={[styles.walletText, {color: color.udongo}]}>· Sort it →</T>
            </T>
          </Pressable>
          {streak > 0 ? <T style={[styles.walletText, {color: color.mwitu}]}>{streak}-week streak</T> : null}
        </View>
        {error ? <T style={styles.error}>{error}</T> : null}
      </View>

      <View style={styles.pills}>
        <View style={styles.pillWide}>
          <Pill dark label="Add money" icon="add" onPress={() => navigation.navigate('Money', {mode: 'add', destId: 'wallet'})} />
        </View>
        <View style={styles.pillSlot}>
          <Pill label="Move" icon="move" onPress={openMove} />
        </View>
        <View style={styles.pillSlot}>
          <Pill label="Out" icon="withdraw" onPress={() => navigation.navigate('Withdraw')} />
        </View>
      </View>

      <View style={[styles.sectionRow, {paddingBottom: 12}]}>
        <T style={styles.h2}>Your pots</T>
        <Pressable onPress={() => navigation.navigate('Pots')} hitSlop={14} accessibilityRole="button">
          <T style={styles.link}>See all →</T>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
        {pots.map(p => (
          <Jar key={p.id} pot={p} size="home" width={146} onPress={() => navigation.navigate('PotDetail', {potId: p.id})} />
        ))}
        <Pressable
          onPress={() => navigation.navigate('CreatePot')}
          accessibilityRole="button"
          accessibilityLabel="New pot"
          style={[styles.ghost, arch(110)]}>
          <Icon name="add" size={22} color={color.muted} strokeWidth={2.4} />
          <T style={styles.ghostText}>New pot</T>
        </Pressable>
      </ScrollView>

      <Pressable
        onPress={() => navigation.navigate('Autopilot')}
        accessibilityRole="button"
        accessibilityLabel={`Autopilot, ${active.length} on. ${autoLine}`}
        style={styles.auto}>
        <Tile icon="auto" bg={color.zafarani} fg={color.ink} iconSize={20} />
        <View style={styles.autoText}>
          <Eyebrow size={10.5} style={{color: color.zafarani}}>
            AUTOPILOT · {active.length} ON
          </Eyebrow>
          <T style={styles.autoLine}>{autoLine}</T>
        </View>
        <Icon name="chevron" size={18} color={color.cream} />
      </Pressable>

      <View style={[styles.sectionRow, {paddingBottom: 8}]}>
        <T style={styles.h3}>Recent</T>
        <Pressable onPress={() => navigation.navigate('Activity')} hitSlop={14} accessibilityRole="button">
          <T style={styles.link}>All activity →</T>
        </Pressable>
      </View>
      <View style={styles.recent}>
        {recent.length === 0 ? <T style={styles.empty}>No activity yet. Add money to get started.</T> : null}
        {recent.map(a => (
          <ActivityRow key={a.id} activity={a} onPress={() => navigation.navigate('Receipt', {activityId: a.id})} />
        ))}
      </View>
      <T style={styles.testnet}>Testnet demo only. No real or redeemable KES is processed.</T>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4, paddingHorizontal: 20},
  headerText: {flex: 1, minWidth: 0},
  greeting: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 15.6, color: color.muted},
  name: {fontFamily: font.display, fontSize: 30, lineHeight: 31.5, letterSpacing: -0.6},
  headerButtons: {flexDirection: 'row', gap: 8},
  round: {width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center'},
  dot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: color.udongo,
    borderWidth: 2,
    borderColor: color.paper,
  },
  initials: {fontFamily: font.display, fontSize: 15, lineHeight: 15, color: color.cream},
  totals: {paddingTop: 22, paddingHorizontal: 20},
  total: {marginTop: 8},
  segs: {flexDirection: 'row', gap: 3, height: 12, marginTop: 14},
  seg: {borderRadius: 6},
  walletRow: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 10},
  walletText: {fontFamily: font.bodySemi, fontSize: 12, lineHeight: 12, color: color.muted},
  error: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 18.2, color: color.udongo, marginTop: 12},
  pills: {flexDirection: 'row', gap: 8, paddingTop: 18, paddingHorizontal: 20},
  pillWide: {flex: 1.3},
  pillSlot: {flex: 1},
  pill: {
    height: 48,
    borderRadius: 24,
    backgroundColor: color.paper,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pillDark: {backgroundColor: color.ink},
  pillText: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 14},
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  h2: {fontFamily: font.display, fontSize: 22, lineHeight: 22, letterSpacing: -0.22},
  h3: {fontFamily: font.display, fontSize: 18, lineHeight: 18},
  link: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 13, color: color.udongo},
  carousel: {gap: 10, paddingHorizontal: 20},
  ghost: {
    width: 110,
    height: 212,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#C9BBA4',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ghostText: {fontFamily: font.bodyBold, fontSize: 13, lineHeight: 15.6, color: color.muted},
  auto: {
    marginTop: 16,
    marginHorizontal: 20,
    borderRadius: 22,
    backgroundColor: color.ink,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  autoText: {flex: 1},
  autoLine: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2, color: color.cream, marginTop: 4},
  recent: {marginHorizontal: 20, backgroundColor: color.paper, borderRadius: 22, paddingVertical: 4, paddingHorizontal: 14},
  empty: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 19.5, color: color.muted, paddingVertical: 11},
  testnet: {
    fontFamily: font.bodyMedium,
    fontSize: 12,
    lineHeight: 16.8,
    color: color.muted,
    textAlign: 'center',
    marginTop: 16,
    marginHorizontal: 20,
  },
});
