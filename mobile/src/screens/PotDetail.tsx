import React, {useCallback, useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, View} from 'react-native';
import {useFocusEffect, useIsFocused, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';

import {api, ApiError, type Activity, type Pot, type SavingsRule} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {
  ActivityRow,
  Amount,
  ArchTile,
  CircleButton,
  Eyebrow,
  T,
  Tile,
  Toggle,
  useBottomPad,
  useToast,
  useTopPad,
} from '../components/kit';
import {activityVisual, activityWhen, kes, potVisual, ruleVisual, shortDate} from '../data/visual';
import {Icon} from '../Icon';
import type {RootStackParamList} from '../navigation/types';
import {color, font} from '../theme';

const GLASS = 'rgba(255,253,249,0.2)';
const DAY_MS = 86_400_000;

function Stat({label, value, suffix}: {label: string; value: string; suffix?: string}) {
  return (
    <View style={[styles.cream, styles.stat]}>
      <Eyebrow size={10} tracking={0.14}>
        {label}
      </Eyebrow>
      <T style={styles.statValue}>
        {value}
        {suffix ? <T style={styles.statSuffix}>{suffix}</T> : null}
      </T>
    </View>
  );
}

export function PotDetailScreen({route}: {route: {params: {potId: string}}}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const toast = useToast();
  const focused = useIsFocused();
  const top = useTopPad();
  const bottom = useBottomPad();
  const {potId} = route.params;
  const [pot, setPot] = useState<Pot | null>(null);
  const [recent, setRecent] = useState<Activity[]>([]);
  const [rules, setRules] = useState<SavingsRule[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const [result, ruleResult] = await Promise.all([api.potDetail(state.token, potId), api.rules(state.token)]);
      setPot(result.pot);
      setRecent(result.recentActivity);
      setRules(ruleResult.rules.filter(r => r.destinationPotId === potId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load this pot.');
    } finally {
      setRefreshing(false);
    }
  }, [state, potId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function onToggle(rule: SavingsRule) {
    if (state.status !== 'signed-in') {
      return;
    }
    try {
      await api.toggleRule(state.token, rule.id, !rule.active);
      toast(rule.active ? 'Rule paused.' : 'Rule back on.');
      await load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update the rule.');
    }
  }

  if (!pot) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{paddingTop: top + 4, paddingHorizontal: 16}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={color.muted} />}>
        <CircleButton kind="back" bg={color.cream} onPress={navigation.goBack} />
        {error ? <T style={styles.error}>{error}</T> : null}
      </ScrollView>
    );
  }

  const v = potVisual(pot);
  const ring = {borderColor: v.fg === color.ink ? 'rgba(29,26,22,0.14)' : GLASS};
  const isLockedType = pot.type === 'LOCKED';
  const unlock = pot.unlockAt ? shortDate(pot.unlockAt) : '';
  const unlockShort = pot.unlockAt ? shortDate(pot.unlockAt, false) : '';
  const now = Date.now();
  const created = Date.parse(pot.createdAt);
  const unlockMs = pot.unlockAt ? Date.parse(pot.unlockAt) : now;
  const days = Math.max(0, Math.ceil((unlockMs - now) / DAY_MS));
  const elapsed = unlockMs > created ? Math.min(1, Math.max(0, (now - created) / (unlockMs - created))) : 1;
  const autoSaved = recent
    .filter(a => a.type === 'AUTO_ALLOCATION' && a.amountMinor !== null)
    .reduce((sum, a) => sum + BigInt(a.amountMinor!), 0n);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingBottom: bottom}}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={v.fg} />}>
      {focused ? <StatusBar barStyle={v.fg === color.paper ? 'light-content' : 'dark-content'} /> : null}
      <View style={[styles.overscroll, {backgroundColor: v.bg}]} />
      <View style={[styles.header, {backgroundColor: v.bg, paddingTop: top}]}>
        <View style={[styles.ring, styles.ringOuter, ring, {top: top + 18}]} />
        <View style={[styles.ring, styles.ringInner, ring, {top: top + 58}]} />
        <View style={styles.headerButtons}>
          <CircleButton kind="back" bg={GLASS} fg={v.fg} onPress={navigation.goBack} />
          <CircleButton kind="edit" bg={GLASS} fg={v.fg} onPress={() => toast('Rename, recolour or close this pot.')} />
        </View>
        <View style={styles.headerBody}>
          <View style={styles.headerTop}>
            <ArchTile icon={v.icon} bg={color.cream} fg={v.ink} width={50} height={56} />
            {pot.locked ? (
              <View style={[styles.stamp, {borderColor: v.fg}]}>
                <T style={[styles.stampTitle, {color: v.fg}]}>IMEFUNGWA</T>
                <T style={[styles.stampSub, {color: v.fg}]}>LOCKED · {unlock.toUpperCase()}</T>
              </View>
            ) : (
              <View style={[styles.typePill, {borderColor: v.fg}]}>
                <T style={[styles.typePillText, {color: v.fg}]}>{v.typeCaps} POT</T>
              </View>
            )}
          </View>
          <T style={[styles.name, {color: v.fg}]}>{pot.name}</T>
          <Amount
            value={v.bal}
            size={58}
            prefixColor={v.fg}
            prefixOpacity={0.85}
            textColor={v.fg}
            style={styles.balance}
          />
        </View>
      </View>

      <View style={styles.sheet}>
        {error ? <T style={[styles.error, styles.errorInSheet]}>{error}</T> : null}

        {isLockedType ? (
          <>
            <View style={styles.headline}>
              <T style={styles.h1}>
                {pot.locked ? `${days} ${days === 1 ? 'day' : 'days'}` : 'Open'}
                <T style={[styles.h1, {color: color.udongo}]}>{pot.locked ? ' to go' : ' now'}</T>
              </T>
              <T style={styles.aside}>
                {pot.locked ? 'opens' : 'opened'} {unlock}
              </T>
            </View>
            <View style={styles.ticks}>
              {Array.from({length: 30}, (_, i) => (
                <View
                  key={i}
                  style={[styles.tick, {backgroundColor: i < Math.round(elapsed * 30) ? color.udongo : color.line}]}
                />
              ))}
            </View>
            <View style={styles.tickLabels}>
              <T style={styles.tickLabel}>
                Sealed {activityWhen(pot.createdAt).group === 'Today' ? 'today' : shortDate(pot.createdAt, false)}
              </T>
              <T style={styles.tickLabel}>
                {pot.targetAmountMinor ? `Goal ${kes(pot.targetAmountMinor)} · ${v.prog}% there` : 'No goal set'}
              </T>
            </View>
            <View style={[styles.cream, styles.trust]}>
              <Icon name="shield" size={22} color={color.mwitu} />
              <T style={styles.trustText}>Locked by contract. Not even we can open it early.</T>
            </View>
          </>
        ) : pot.type === 'TARGET' ? (
          <>
            <View style={styles.headline}>
              <T style={styles.h1}>
                {v.prog}%<T style={[styles.h1, {color: color.udongo}]}> there</T>
              </T>
              <T style={styles.aside}>goal KES {kes(pot.targetAmountMinor)}</T>
            </View>
            <View style={styles.bar}>
              <View style={[styles.barFill, {width: `${v.prog}%`, backgroundColor: v.bar}]} />
            </View>
            <View style={[styles.stats, {marginTop: 14}]}>
              <Stat label="REMAINING" value={kes(pot.remainingMinor)} />
              <Stat
                label={pot.targetDate ? `BY ${shortDate(pot.targetDate).toUpperCase()}` : 'WEEKLY PACE'}
                value={pot.pacing ? kes((((BigInt(pot.pacing.weeklyMinor) + 9999n) / 10000n) * 10000n).toString()) : '—'}
                suffix={pot.pacing ? '/wk' : undefined}
              />
            </View>
            <T style={styles.note}>Withdrawing is allowed, but it moves you further from your goal.</T>
          </>
        ) : (
          <>
            <View style={styles.stats}>
              <Stat label="ACCESS" value="Any time" />
              <Stat label="AUTO-SAVED · RECENT" value={`KES ${kes(autoSaved.toString())}`} />
            </View>
            <T style={styles.note}>Your safety net. Add and withdraw whenever you need to.</T>
          </>
        )}

        <View style={styles.actions}>
          <Pressable
            onPress={() => navigation.navigate('Money', {mode: 'add', destId: pot.id})}
            accessibilityRole="button"
            accessibilityLabel="Add money"
            style={[styles.action, styles.actionAdd]}>
            <Icon name="add" size={17} color={color.cream} strokeWidth={2.6} />
            <T style={[styles.actionText, {color: color.cream}]}>Add money</T>
          </Pressable>
          {pot.locked ? (
            <Pressable
              onPress={() => toast(`Your ${pot.name} Pot is locked until ${unlock}.`)}
              accessibilityRole="button"
              accessibilityLabel={`Withdraw unavailable. Opens ${unlockShort}`}
              style={[styles.action, styles.actionLocked]}>
              <Icon name="lock" size={16} color={color.muted} />
              <T style={[styles.actionText, {color: color.muted}]}>Opens {unlockShort}</T>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => navigation.navigate('Withdraw', {sourceId: pot.id})}
              accessibilityRole="button"
              accessibilityLabel="Withdraw"
              style={[styles.action, styles.actionOut]}>
              <Icon name="withdraw" size={16} color={color.ink} />
              <T style={styles.actionText}>Withdraw</T>
            </Pressable>
          )}
        </View>

        {rules.length > 0 ? <T style={styles.h3}>Filling this pot</T> : null}
        {rules.map(r => {
          const rv = ruleVisual(r);
          return (
            <View key={r.id} style={[styles.cream, styles.rule]}>
              <Tile icon={rv.icon} bg={color.zafarani} fg={color.ink} size={38} />
              <View style={styles.ruleText}>
                <T style={styles.ruleTitle}>{rv.title}</T>
                <T style={styles.ruleState}>{rv.state}</T>
              </View>
              <Toggle on={r.active} onPress={() => void onToggle(r)} label={rv.title} />
            </View>
          );
        })}

        <T style={styles.h3}>Recent</T>
        {recent.length === 0 ? <T style={styles.empty}>No activity yet. Add money to get started.</T> : null}
        {recent.slice(0, 4).map(a => (
          <View key={a.id} style={styles.rowWrap}>
            <ActivityRow
              activity={a}
              sub={activityVisual(a).when.full}
              padding={10}
              onPress={() => navigation.navigate('Receipt', {activityId: a.id})}
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.paper},
  error: {fontFamily: font.bodySemi, fontSize: 13, lineHeight: 18.2, color: color.udongo, marginTop: 16},
  errorInSheet: {marginTop: 0, marginBottom: 16},
  overscroll: {position: 'absolute', left: 0, right: 0, top: -600, height: 600},
  header: {paddingBottom: 52, overflow: 'hidden'},
  ring: {position: 'absolute', borderWidth: 2, borderBottomWidth: 0},
  ringOuter: {right: -70, width: 264, height: 364, borderTopLeftRadius: 132, borderTopRightRadius: 132},
  ringInner: {right: -40, width: 204, height: 324, borderTopLeftRadius: 102, borderTopRightRadius: 102},
  headerButtons: {flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, paddingHorizontal: 16},
  headerBody: {paddingTop: 18, paddingHorizontal: 22},
  headerTop: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start'},
  stamp: {
    transform: [{rotate: '-8deg'}],
    borderWidth: 2.5,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  stampTitle: {fontFamily: font.display, fontSize: 18, lineHeight: 18, letterSpacing: 0.72},
  stampSub: {fontFamily: font.bodyBold, fontSize: 9.5, lineHeight: 9.5, letterSpacing: 1.33, marginTop: 5},
  typePill: {borderWidth: 2, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, marginTop: 8},
  typePillText: {fontFamily: font.bodyBold, fontSize: 10.5, lineHeight: 10.5, letterSpacing: 1.47},
  name: {fontFamily: font.display, fontSize: 36, lineHeight: 36, letterSpacing: -0.72, marginTop: 16},
  balance: {marginTop: 10},
  sheet: {
    marginTop: -30,
    backgroundColor: color.paper,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 24,
    paddingHorizontal: 20,
  },
  headline: {flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between'},
  h1: {fontFamily: font.display, fontSize: 30, lineHeight: 30, letterSpacing: -0.6},
  aside: {fontFamily: font.bodySemi, fontSize: 12, lineHeight: 12, color: color.muted},
  ticks: {flexDirection: 'row', gap: 3, marginTop: 14},
  tick: {flex: 1, height: 22, borderRadius: 3},
  tickLabels: {flexDirection: 'row', justifyContent: 'space-between', marginTop: 8},
  tickLabel: {fontFamily: font.bodySemi, fontSize: 11.5, lineHeight: 11.5, color: color.muted},
  cream: {borderRadius: 18, backgroundColor: color.cream, paddingVertical: 12, paddingHorizontal: 14},
  trust: {marginTop: 16, flexDirection: 'row', gap: 10, alignItems: 'center'},
  trustText: {flex: 1, fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 18.2},
  bar: {height: 14, borderRadius: 7, backgroundColor: color.line, marginTop: 14, overflow: 'hidden'},
  barFill: {height: 14, borderRadius: 7},
  stats: {flexDirection: 'row', gap: 8},
  stat: {flex: 1},
  statValue: {fontFamily: font.display, fontSize: 20, lineHeight: 20, marginTop: 8},
  statSuffix: {fontFamily: font.bodySemi, fontSize: 12, color: color.muted},
  note: {fontFamily: font.bodyMedium, fontSize: 12.5, lineHeight: 17.5, color: color.muted, marginTop: 10},
  actions: {flexDirection: 'row', gap: 8, marginTop: 16},
  action: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionAdd: {backgroundColor: color.ink, borderColor: color.ink},
  actionOut: {backgroundColor: color.paper, borderColor: color.ink},
  actionLocked: {backgroundColor: color.cream, borderColor: color.cream},
  actionText: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 15},
  h3: {fontFamily: font.display, fontSize: 18, lineHeight: 18, marginTop: 24},
  rule: {flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10},
  ruleText: {flex: 1},
  ruleTitle: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 16.8},
  ruleState: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 15.6, color: color.muted},
  empty: {fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 19.5, color: color.muted, marginTop: 10},
  rowWrap: {paddingTop: 2},
});
