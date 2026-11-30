import React, {useCallback, useRef, useState} from 'react';
import {Animated, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp, NativeStackScreenProps} from '@react-navigation/native-stack';

import {api, ApiError, type Activity, type ActivityDetail} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {
  ActivityRow,
  Amount,
  Chip,
  CircleButton,
  Eyebrow,
  T,
  TAB_SCREEN_BOTTOM,
  Tile,
  useBottomPad,
  useTopPad,
} from '../components/kit';
import {activityVisual, activityWhen, kes, matchesFilter, type ActivityFilter} from '../data/visual';
import {Icon} from '../Icon';
import type {RootStackParamList} from '../navigation/types';
import {color, font} from '../theme';

const FILTERS: readonly (readonly [ActivityFilter, string, string])[] = [
  ['all', 'All', 'Nothing here yet.'],
  ['in', 'Money in', 'No money in yet.'],
  ['out', 'Money out', 'No money out yet.'],
  ['auto', 'Autopilot', 'No Autopilot activity yet.'],
];
const GROUPS = ['Today', 'Yesterday', 'Earlier'] as const;

export function ActivityScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const top = useTopPad();
  const [entries, setEntries] = useState<Activity[] | null>(null);
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      setEntries((await api.activity(state.token)).activities);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load activity.');
    } finally {
      setRefreshing(false);
    }
  }, [state]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const now = new Date();
  const shown = (entries ?? []).filter(a => matchesFilter(a, filter));
  const groups = GROUPS.map(title => ({
    title,
    items: shown.filter(a => activityWhen(a.occurredAt, now).group === title),
  })).filter(g => g.items.length > 0);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top, paddingBottom: TAB_SCREEN_BOTTOM}}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={color.ink} />}>
      <T style={styles.title}>Activity</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FILTERS.map(([key, label]) => (
          <Chip
            key={key}
            label={label}
            on={filter === key}
            onPress={() => setFilter(key)}
            height={38}
            style={styles.chip}
          />
        ))}
      </ScrollView>
      {error ? <T style={[styles.empty, styles.error]}>{error}</T> : null}
      {entries && groups.length === 0 ? (
        <T style={styles.empty}>{FILTERS.find(([key]) => key === filter)?.[2]}</T>
      ) : null}
      {groups.map(g => (
        <View key={g.title}>
          <Eyebrow size={10.5} style={styles.groupTitle}>
            {g.title}
          </Eyebrow>
          <View style={styles.group}>
            {g.items.map(a => (
              <ActivityRow
                key={a.id}
                activity={a}
                padding={12}
                onPress={() => navigation.navigate('Receipt', {activityId: a.id})}
              />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const shorten = (value: string, head: number, tail: number): string =>
  value.length > head + tail ? `${value.slice(0, head)}…${value.slice(-tail)}` : value;

function Row({label, value, line, chain}: {label: string; value: string; line?: boolean; chain?: boolean}) {
  return (
    <View style={[styles.detailRow, chain ? styles.chainRow : null, line ? styles.topLine : null]}>
      <T style={[styles.detailText, chain ? styles.chainText : null, styles.muted]}>{label}</T>
      <T style={[styles.detailText, styles.detailValue, chain ? styles.chainText : null]}>{value}</T>
    </View>
  );
}

export function ReceiptScreen({navigation, route}: NativeStackScreenProps<RootStackParamList, 'Receipt'>) {
  const {state} = useAuth();
  const {activityId} = route.params;
  const top = useTopPad();
  const bottom = useBottomPad();
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chainOpen, setChainOpen] = useState(false);
  const turn = useRef(new Animated.Value(0)).current;

  useFocusEffect(
    useCallback(() => {
      if (state.status !== 'signed-in') {
        return;
      }
      void api
        .activityDetail(state.token, activityId)
        .then(setDetail)
        .catch((err: unknown) => {
          setError(err instanceof ApiError ? err.message : 'Could not load details.');
        });
    }, [state, activityId]),
  );

  const toggleChain = () => {
    Animated.timing(turn, {toValue: chainOpen ? 0 : 1, duration: 200, useNativeDriver: true}).start();
    setChainOpen(!chainOpen);
  };

  const a = detail?.activity;
  const v = a ? activityVisual(a) : null;
  const stellar = detail?.stellar;
  const hash = stellar?.transactionHash ?? null;
  const done = a?.status === 'COMPLETED';
  const status = v?.blocked
    ? {label: 'Blocked · pot locked', bg: color.udongo}
    : done
    ? {label: 'Confirmed', bg: color.mwitu}
    : {label: a ? a.status.charAt(0) + a.status.slice(1).toLowerCase() : '', bg: color.muted};

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top + 4, paddingBottom: bottom, paddingHorizontal: 20}}>
      <View style={styles.header}>
        <CircleButton kind="back" onPress={() => navigation.goBack()} />
        <T style={styles.headerTitle}>Receipt</T>
        <View style={styles.headerSpacer} />
      </View>
      {error ? <T style={[styles.empty, styles.error]}>{error}</T> : null}
      {a && v && stellar ? (
        <>
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Tile icon={v.icon} bg={v.bg} fg={v.fg} size={52} radius={16} iconSize={24} />
              <View style={[styles.pill, {backgroundColor: status.bg}]}>
                {done ? <Icon name="verified" size={14} color={color.paper} strokeWidth={2.4} /> : null}
                <T style={styles.pillText}>{status.label}</T>
              </View>
            </View>
            <T style={styles.cardTitle}>{v.title}</T>
            {a.amountMinor !== null && a.amountMinor !== '0' ? (
              <Amount value={kes(a.amountMinor)} size={52} prefixTop={8} style={styles.amount} />
            ) : null}
            <View style={styles.tear}>
              <View style={styles.tearDash} />
            </View>
            <Row label="Pot" value={v.potName} />
            {a.relatedPotName ? <Row label="Related pot" value={a.relatedPotName} line /> : null}
            <Row label="When" value={v.when.full} line />
            {hash ? null : (
              <T style={[styles.note, styles.topLine]}>
                {v.blocked
                  ? "No money moved. This pot is locked, so the withdrawal was refused and there's no transaction to show."
                  : stellar.note}
              </T>
            )}
          </View>
          {hash ? (
            <View style={styles.chain}>
              <Pressable
                onPress={toggleChain}
                accessibilityRole="button"
                accessibilityLabel="Verified on Stellar"
                accessibilityState={{expanded: chainOpen}}
                style={styles.chainHead}>
                <View style={styles.chainLabel}>
                  <Icon name="verified" size={20} color={color.mwitu} />
                  <T style={styles.chainTitle}>Verified on Stellar</T>
                </View>
                <Animated.View
                  style={{
                    transform: [{rotate: turn.interpolate({inputRange: [0, 1], outputRange: ['0deg', '90deg']})}],
                  }}>
                  <Icon name="chevron" size={18} color={color.muted} />
                </Animated.View>
              </Pressable>
              {chainOpen ? (
                <>
                  <Row
                    chain
                    line
                    label="Network"
                    value={stellar.network === 'TESTNET' ? 'Stellar Testnet' : stellar.network}
                  />
                  <View style={[styles.detailRow, styles.chainRow, styles.topLine]}>
                    <T style={[styles.detailText, styles.chainText, styles.muted]}>Transaction</T>
                    <T style={styles.mono}>{shorten(hash, 10, 6)}</T>
                  </View>
                  {stellar.contractId ? (
                    <View style={[styles.detailRow, styles.chainRow, styles.topLine]}>
                      <T style={[styles.detailText, styles.chainText, styles.muted]}>Contract</T>
                      <T style={styles.mono}>{shorten(stellar.contractId, 8, 5)}</T>
                    </View>
                  ) : null}
                  <T selectable style={[styles.fullHash, styles.topLine]}>
                    {hash}
                  </T>
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => void Linking.openURL(`https://stellar.expert/explorer/testnet/tx/${hash}`)}
                    style={styles.explorer}>
                    <T style={styles.explorerText}>View on Stellar Expert</T>
                    <Icon name="external" size={15} color={color.ink} />
                  </Pressable>
                </>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
      <T style={styles.footer}>Testnet demo · KESD is a test asset, not real KES.</T>
    </ScrollView>
  );
}

const MONO = Platform.select({ios: 'Menlo', default: 'monospace'});

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  title: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 31.5,
    letterSpacing: -0.6,
    paddingTop: 4,
    paddingHorizontal: 20,
  },
  chips: {gap: 8, paddingTop: 16, paddingHorizontal: 20},
  chip: {paddingHorizontal: 15},
  empty: {
    paddingVertical: 40,
    paddingHorizontal: 20,
    textAlign: 'center',
    fontFamily: font.bodyMedium,
    fontSize: 14,
    lineHeight: 21,
    color: color.muted,
  },
  error: {color: color.udongo, paddingVertical: 16},
  groupTitle: {paddingTop: 22, paddingHorizontal: 20, paddingBottom: 10},
  group: {marginHorizontal: 20, backgroundColor: color.paper, borderRadius: 22, paddingVertical: 2, paddingHorizontal: 14},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  headerTitle: {fontFamily: font.bodyBold, fontSize: 16, lineHeight: 20},
  headerSpacer: {width: 44},
  card: {marginTop: 20, borderRadius: 28, backgroundColor: color.paper, paddingTop: 24, paddingHorizontal: 20, paddingBottom: 8},
  cardTop: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start'},
  pill: {height: 30, paddingHorizontal: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 6},
  pillText: {fontFamily: font.bodyBold, fontSize: 12, lineHeight: 15, color: color.paper},
  cardTitle: {fontFamily: font.display, fontSize: 22, lineHeight: 25.3, marginTop: 18},
  amount: {marginTop: 8},
  tear: {height: 2, overflow: 'hidden', marginTop: 20, marginHorizontal: -20, marginBottom: 4},
  tearDash: {height: 4, borderWidth: 2, borderStyle: 'dashed', borderColor: color.line},
  detailRow: {flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 12},
  chainRow: {paddingVertical: 11},
  topLine: {borderTopWidth: 1, borderTopColor: color.line},
  detailText: {fontFamily: font.bodySemi, fontSize: 14, lineHeight: 18.2},
  chainText: {fontSize: 13, lineHeight: 16.9},
  detailValue: {flexShrink: 1, textAlign: 'right'},
  muted: {color: color.muted},
  note: {paddingVertical: 12, fontFamily: font.bodyMedium, fontSize: 13, lineHeight: 19.5, color: color.muted},
  chain: {marginTop: 12, borderRadius: 22, backgroundColor: color.paper, paddingVertical: 4, paddingHorizontal: 18},
  chainHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14},
  chainLabel: {flexDirection: 'row', alignItems: 'center', gap: 10},
  chainTitle: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 17},
  mono: {fontFamily: MONO, fontSize: 12, lineHeight: 16.9},
  fullHash: {fontFamily: MONO, fontSize: 12, lineHeight: 18, color: color.muted, paddingVertical: 11},
  explorer: {
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: color.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    marginBottom: 14,
  },
  explorerText: {fontFamily: font.bodyBold, fontSize: 13.5, lineHeight: 17},
  footer: {fontFamily: font.bodyMedium, fontSize: 12, lineHeight: 18, color: color.muted, marginTop: 14, textAlign: 'center'},
});
