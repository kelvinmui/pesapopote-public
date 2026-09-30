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
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Ban,
  BellOff,
  BellRing,
  LockOpen,
  PlusCircle,
  ReceiptText,
  Zap,
} from 'lucide-react-native';

import {api, ApiError, type Activity} from '../api/client';
import {activityTitle, formatDateTime} from '../api/format';
import {useAuth} from '../auth/AuthContext';
import {Heading, Notice, Screen, Subtext} from '../components/ui';
import type {RootStackParamList} from '../navigation/types';
import {lightPalette, darkPalette, fontSizes, font, fontWeights, borderRadius, spacing} from '../theme';
import type {Palette} from '../theme';

export function ActivityIcon({palette, type}: {palette: Palette; type: string}) {
  const color = palette.textSecondary;
  const size = 18;
  switch (type) {
    case 'DEPOSIT':
      return <ArrowDownToLine color={color} size={size} />;
    case 'WITHDRAWAL':
      return <ArrowUpFromLine color={color} size={size} />;
    case 'AUTO_ALLOCATION':
      return <Zap color={color} size={size} />;
    case 'POT_CREATED':
      return <PlusCircle color={color} size={size} />;
    case 'WITHDRAWAL_BLOCKED':
      return <Ban color={color} size={size} />;
    case 'RULE_CREATED':
      return <BellRing color={color} size={size} />;
    case 'RULE_DISABLED':
      return <BellOff color={color} size={size} />;
    case 'POT_UNLOCKED':
      return <LockOpen color={color} size={size} />;
    case 'TOP_UP':
      return <ArrowDownToLine color={color} size={size} />;
    case 'CASH_OUT':
      return <ArrowUpFromLine color={color} size={size} />;
    default:
      return <ReceiptText color={color} size={size} />;
  }
}

function dayBucket(iso: string, now: Date): string {
  const date = new Date(iso);
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (diffDays <= 0) {
    return 'Today';
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  return 'Earlier';
}

export function ActivityScreen() {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const [entries, setEntries] = useState<Activity[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const result = await api.activity(state.token);
      setEntries(result.activities);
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
  const buckets: {title: string; items: Activity[]}[] = [];
  for (const entry of entries) {
    const title = dayBucket(entry.occurredAt, now);
    const bucket = buckets.find(item => item.title === title);
    if (bucket) {
      bucket.items.push(entry);
    } else {
      buckets.push({title, items: [entry]});
    }
  }

  return (
    <Screen palette={palette}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
        <Heading palette={palette} text="Activity" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        {entries.length === 0 && !refreshing ? (
          <Subtext palette={palette} text="Nothing here yet. Your deposits, withdrawals, and automatic savings will appear here." />
        ) : null}
        {buckets.map(bucket => (
          <View key={bucket.title}>
            <Text style={[styles.bucket, {color: palette.textSecondary}]}>{bucket.title.toUpperCase()}</Text>
            {bucket.items.map(entry => (
              <TouchableOpacity
                key={entry.id}
                style={[styles.row, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}
                onPress={() => navigation.navigate('ActivityDetail', {activityId: entry.id})}>
                <View style={styles.rowContent}>
                  <ActivityIcon palette={palette} type={entry.type} />
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, {color: palette.textPrimary}]}>
                      {activityTitle(entry.type, entry.amountMinor, entry.potName)}
                    </Text>
                    <Text style={[styles.rowMeta, {color: palette.textSecondary}]}>
                      {formatDateTime(entry.occurredAt)} · View Details
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

export function ActivityDetailScreen({route}: {route: {params: {activityId: string}}}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const {state} = useAuth();
  const {activityId} = route.params;
  const [detail, setDetail] = useState<{
    activity: Activity;
    stellar: {network: string; transactionHash: string | null; verification: string; note: string};
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <Screen palette={palette}>
      <ScrollView contentContainerStyle={styles.content}>
        <Heading palette={palette} text="Transaction Details" fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        {detail ? (
          <View style={[styles.card, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
            <DetailRow palette={palette} label="Type" value={detail.activity.type} />
            <DetailRow
              palette={palette}
              label="Title"
              value={activityTitle(detail.activity.type, detail.activity.amountMinor, detail.activity.potName)}
            />
            {detail.activity.relatedPotName ? (
              <DetailRow palette={palette} label="Related pot" value={detail.activity.relatedPotName} />
            ) : null}
            <DetailRow palette={palette} label="Status" value={detail.activity.status} />
            <DetailRow palette={palette} label="Network" value={detail.stellar.network === 'TESTNET' ? 'Stellar Testnet' : detail.stellar.network} />
            <DetailRow
              palette={palette}
              label="Transaction"
              value={detail.stellar.transactionHash ?? 'Pending testnet sync'}
            />
            <DetailRow palette={palette} label="Timestamp" value={formatDateTime(detail.activity.occurredAt)} />
            <Subtext palette={palette} text={detail.stellar.note} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function DetailRow({palette, label, value}: {palette: Palette; label: string; value: string}) {
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailLabel, {color: palette.textSecondary}]}>{label}</Text>
      <Text style={[styles.detailValue, {color: palette.textPrimary}]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.xxl,
  },
  bucket: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
    marginTop: spacing.xl,
    textTransform: 'uppercase',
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
  },
  card: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  detailRow: {
    paddingVertical: spacing.xs,
  },
  detailLabel: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 0.6,
  },
  detailValue: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
  },
});