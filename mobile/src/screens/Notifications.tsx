import React, {useCallback, useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StyleSheet, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';

import {api, ApiError, type Activity} from '../api/client';
import {useAuth} from '../auth/AuthContext';
import {CircleButton, T, Tile, useBottomPad, useTopPad} from '../components/kit';
import {activityVisual, kes} from '../data/visual';
import type {RootStackParamList} from '../navigation/types';
import {getPref, lastSeenKey, setPref} from '../storage/prefs';
import {color, font} from '../theme';

/** Activity types worth surfacing as notifications. */
export const NOTIFIABLE_TYPES = [
  'AUTO_ALLOCATION',
  'WITHDRAWAL_BLOCKED',
  'POT_UNLOCKED',
  'RULE_CREATED',
  'RULE_DISABLED',
  'PAYDAY_DEPOSIT',
];

export function isNotifiable(type: string): boolean {
  return NOTIFIABLE_TYPES.includes(type);
}

/** ids of items newer than the stored cursor are "unread". */
export function unreadIds(items: Activity[], lastSeen: string | null): Set<string> {
  if (!lastSeen) {
    return new Set(items.filter(item => isNotifiable(item.type)).map(item => item.id));
  }
  const cursor = Date.parse(lastSeen);
  if (Number.isNaN(cursor)) {
    return new Set();
  }
  return new Set(
    items
      .filter(item => isNotifiable(item.type) && Date.parse(item.occurredAt) > cursor)
      .map(item => item.id),
  );
}

function copy(a: Activity): {title: string; sub: string} {
  const pot = a.potName ?? 'Your pot';
  const amount = `KES ${kes(a.amountMinor)}`;
  switch (a.type) {
    case 'AUTO_ALLOCATION':
      return {title: `Autopilot saved ${amount}`, sub: `Went to ${pot}.`};
    case 'PAYDAY_DEPOSIT':
      return {title: `Payday deposit of ${amount}`, sub: `Moved into ${pot}.`};
    case 'WITHDRAWAL_BLOCKED':
      return {title: `${pot} stayed locked`, sub: 'An early withdrawal was stopped.'};
    case 'POT_UNLOCKED':
      return {title: `${pot} is unlocked`, sub: 'You can withdraw from it now.'};
    case 'RULE_CREATED':
      return {title: 'Autopilot rule switched on', sub: `Saving into ${pot}.`};
    case 'RULE_DISABLED':
      return {title: 'Autopilot rule paused', sub: `Saving into ${pot} is on hold.`};
    default:
      return {title: activityVisual(a).title, sub: pot};
  }
}

export function NotificationsScreen({navigation}: NativeStackScreenProps<RootStackParamList, 'Notifications'>) {
  const {state} = useAuth();
  const top = useTopPad();
  const bottom = useBottomPad();
  const [items, setItems] = useState<Activity[] | null>(null);
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (markRead: boolean) => {
      if (state.status !== 'signed-in') {
        return;
      }
      setRefreshing(true);
      setError(null);
      try {
        const result = await api.activity(state.token);
        const notifiable = result.activities.filter(entry => isNotifiable(entry.type));
        setItems(notifiable);
        if (markRead) {
          const key = lastSeenKey(state.profile.id);
          setUnread(unreadIds(notifiable, await getPref(key)));
          await setPref(key, new Date().toISOString());
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Could not load notifications.');
      } finally {
        setRefreshing(false);
      }
    },
    [state],
  );

  useFocusEffect(
    useCallback(() => {
      void load(true);
    }, [load]),
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{paddingTop: top + 4, paddingBottom: bottom, paddingHorizontal: 20}}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(false)} tintColor={color.ink} />}>
      <CircleButton kind="back" onPress={() => navigation.goBack()} style={styles.back} />
      <T style={styles.title}>Notifications</T>
      {error ? <T style={[styles.empty, styles.error]}>{error}</T> : null}
      {items?.length === 0 ? (
        <T style={styles.empty}>
          You're all caught up. Automatic savings, rule changes and unlocks will appear here.
        </T>
      ) : null}
      <View style={styles.list}>
        {items?.map(a => {
          const v = activityVisual(a);
          const {title, sub} = copy(a);
          const dot = unread.has(a.id);
          return (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`${dot ? 'Unread. ' : ''}${title}. ${sub}`}
              onPress={() => navigation.navigate('Receipt', {activityId: a.id})}
              style={styles.card}>
              <Tile icon={v.icon} bg={v.bg} fg={v.fg} />
              <View style={styles.cardText}>
                <View style={styles.cardHead}>
                  <T style={styles.cardTitle}>{title}</T>
                  {dot ? <View style={styles.dot} /> : null}
                </View>
                <T style={styles.cardSub}>{sub}</T>
                <T style={styles.cardTime}>{v.when.full}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: color.cream},
  back: {alignSelf: 'flex-start'},
  title: {fontFamily: font.display, fontSize: 30, lineHeight: 31.5, letterSpacing: -0.6, marginTop: 22},
  empty: {
    paddingVertical: 40,
    textAlign: 'center',
    fontFamily: font.bodyMedium,
    fontSize: 14,
    lineHeight: 21,
    color: color.muted,
  },
  error: {color: color.udongo, paddingVertical: 16},
  list: {gap: 8, marginTop: 18},
  card: {flexDirection: 'row', gap: 12, backgroundColor: color.paper, borderRadius: 20, padding: 14},
  cardText: {flex: 1},
  cardHead: {flexDirection: 'row', justifyContent: 'space-between', gap: 8},
  cardTitle: {flexShrink: 1, fontFamily: font.bodyBold, fontSize: 14, lineHeight: 17.5},
  dot: {width: 9, height: 9, borderRadius: 4.5, backgroundColor: color.udongo, marginTop: 4},
  cardSub: {fontFamily: font.bodyMedium, fontSize: 12.5, lineHeight: 18.125, color: color.body2, marginTop: 3},
  cardTime: {fontFamily: font.bodyMedium, fontSize: 11.5, lineHeight: 14, color: color.muted, marginTop: 8},
});
