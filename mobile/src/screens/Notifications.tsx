import React, {useCallback, useState} from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {BellOff} from 'lucide-react-native';

import {api, ApiError, type Activity} from '../api/client';
import {activityTitle, formatDateTime} from '../api/format';
import {useAuth} from '../auth/AuthContext';
import {Heading, Notice, Screen, Subtext} from '../components/ui';
import {getPref, setPref, lastSeenKey} from '../storage/prefs';
import {ActivityIcon} from './Activity';
import type {RootStackParamList} from '../navigation/types';
import {lightPalette, darkPalette, fontSizes, font, fontWeights, borderRadius, spacing} from '../theme';

/** Activity types worth surfacing as notifications. */
export const NOTIFIABLE_TYPES = [
  'AUTO_ALLOCATION',
  'WITHDRAWAL_BLOCKED',
  'POT_UNLOCKED',
  'RULE_CREATED',
  'RULE_DISABLED',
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

export function NotificationsScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [items, setItems] = useState<Activity[]>([]);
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
        const userId = state.profile.id;
        const notifiable = result.activities.filter(entry => isNotifiable(entry.type));
        setItems(notifiable);
        if (markRead) {
          const now = new Date().toISOString();
          await setPref(lastSeenKey(userId), now);
          setUnread(new Set());
        } else {
          const seen = await getPref(lastSeenKey(userId));
          setUnread(unreadIds(notifiable, seen));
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
      // Visiting the inbox marks everything seen.
      void load(true);
    }, [load]),
  );

  return (
    <Screen palette={palette}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(false)} />}>
        <Heading palette={palette} text="Notifications" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        {items.length === 0 && !refreshing ? (
          <View style={styles.empty}>
            <BellOff color={palette.textTertiary} size={28} />
            <Subtext palette={palette} text="You're all caught up. Automatic savings, rule changes, and unlocks will appear here." align="center" />
          </View>
        ) : null}
        {items.map(entry => (
          <TouchableOpacity
            key={entry.id}
            style={[
              styles.row,
              {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault},
            ]}
            onPress={() => navigation.navigate('ActivityDetail', {activityId: entry.id})}>
            <View style={styles.rowContent}>
              <ActivityIcon palette={palette} type={entry.type} />
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, {color: palette.textPrimary}]}>
                  {activityTitle(entry.type, entry.amountMinor, entry.potName)}
                </Text>
                <Text style={[styles.rowMeta, {color: palette.textSecondary}]}>
                  {formatDateTime(entry.occurredAt)}
                </Text>
              </View>
              {unread.has(entry.id) ? (
                <View style={[styles.dot, {backgroundColor: palette.accent}]} />
              ) : null}
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xxl,
  },
  row: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  rowContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
  },
  rowMeta: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    marginTop: spacing.xs,
  },
  dot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
});
