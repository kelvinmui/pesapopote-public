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
import {ArrowUpFromLine, Lock, LockOpen, Plus} from 'lucide-react-native';

import {api, ApiError, type Activity, type Pot} from '../api/client';
import {activityTitle, formatDateTime, formatMinorUnits, formatUnlockDate} from '../api/format';
import {useAuth} from '../auth/AuthContext';
import {Heading, Notice, Screen, Subtext} from '../components/ui';
import {ActivityIcon} from './Activity';
import {typeLabel} from '../components/PotCard';
import type {RootStackParamList} from '../navigation/types';
import {lightPalette, darkPalette, fontSizes, font, fontWeights, borderRadius, spacing, grid} from '../theme';

export function PotDetailScreen({route}: {route: {params: {potId: string}}}) {
  const palette = useColorScheme() === 'dark' ? darkPalette : lightPalette;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {state} = useAuth();
  const {potId} = route.params;
  const [pot, setPot] = useState<Pot | null>(null);
  const [recent, setRecent] = useState<Activity[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (state.status !== 'signed-in') {
      return;
    }
    setRefreshing(true);
    setError(null);
    try {
      const result = await api.potDetail(state.token, potId);
      setPot(result.pot);
      setRecent(result.recentActivity);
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

  if (!pot) {
    return (
      <Screen palette={palette}>
        <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
          {error ? <Notice palette={palette} tone="error" text={error} /> : null}
        </ScrollView>
      </Screen>
    );
  }

  const withdrawDisabled = pot.locked;

  return (
    <Screen palette={palette}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
        <Text style={[styles.kicker, {color: palette.textSecondary}]}>{typeLabel(pot.type).toUpperCase()} POT</Text>
        <Heading palette={palette} text={pot.name} fontSize={fontSizes.lg} fontWeight={fontWeights.medium} />
        <Text style={[styles.balance, {color: palette.textPrimary}]}>{formatMinorUnits(pot.balanceMinor)}</Text>

        {pot.type === 'TARGET' && pot.targetAmountMinor ? (
          <View style={[styles.panel, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
            <Text style={[styles.panelText, {color: palette.textSecondary}]}>
              of {formatMinorUnits(pot.targetAmountMinor)} · {pot.progress ?? 0}% saved
            </Text>
            <View style={[styles.track, {backgroundColor: palette.borderDefault}]}>
              <View
                style={[
                  styles.fill,
                  {backgroundColor: palette.accent, width: `${Math.min(pot.progress ?? 0, 100)}%`},
                ]}
              />
            </View>
            {pot.remainingMinor ? (
              <Text style={[styles.panelText, {color: palette.textSecondary}]}>
                Remaining: {formatMinorUnits(pot.remainingMinor)}
              </Text>
            ) : null}
            {pot.pacing ? (
              <Text style={[styles.panelText, {color: palette.accent}]}>
                {formatMinorUnits(pot.pacing.weeklyMinor)}/week to reach your goal
              </Text>
            ) : null}
            {pot.goalReached ? (
              <Text style={[styles.panelText, {color: palette.accent}]}>Goal reached 🎉</Text>
            ) : null}
          </View>
        ) : null}

        {pot.type === 'LOCKED' && pot.unlockAt ? (
          <View style={[styles.panel, {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault}]}>
            <View style={styles.panelRow}>
              {pot.locked ? (
                <Lock color={palette.textSecondary} size={16} />
              ) : (
                <LockOpen color={palette.accent} size={16} />
              )}
              <Text style={[styles.lockText, {color: palette.textSecondary}]}>
                {pot.locked ? ` Locked until ${formatUnlockDate(pot.unlockAt)}` : 'Unlocked — withdrawals open'}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.action, {backgroundColor: palette.accent}]}
            onPress={() => navigation.navigate('AddMoney', {potId: pot.id, potName: pot.name})}
            accessibilityRole="button"
            accessibilityLabel="Add Money">
            <View style={styles.actionContent}>
              <Plus color="#FFFFFF" size={17} strokeWidth={2.5} />
              <Text style={styles.actionText}>Add Money</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.action,
              {
                backgroundColor: withdrawDisabled ? palette.borderDefault : palette.surfaceRaised,
                borderColor: palette.borderDefault,
                borderWidth: withdrawDisabled ? 0 : 1,
              },
            ]}
            onPress={() =>
              withdrawDisabled
                ? undefined
                : navigation.navigate('Withdraw', {
                    potId: pot.id,
                    potName: pot.name,
                    balanceMinor: pot.balanceMinor,
                  })
            }
            disabled={withdrawDisabled}
            accessibilityRole="button"
            accessibilityLabel={withdrawDisabled ? 'Withdraw unavailable while locked' : 'Withdraw'}>
            <View style={styles.actionContent}>
              <ArrowUpFromLine
                color={withdrawDisabled ? palette.textSecondary : palette.textPrimary}
                size={17}
                strokeWidth={2.5}
              />
              <Text style={[styles.actionTextDark, {color: withdrawDisabled ? palette.textSecondary : palette.textPrimary}]}>
                {withdrawDisabled && pot.unlockAt
                  ? `Available ${new Date(pot.unlockAt).toLocaleDateString('en-KE', {day: 'numeric', month: 'short', timeZone: 'Africa/Nairobi'})}`
                  : 'Withdraw'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        <Text style={[styles.section, {color: palette.textSecondary}]}>RECENT ACTIVITY</Text>
        {recent.length === 0 ? (
          <Subtext palette={palette} text="No activity yet. Add money to get started." />
        ) : null}
        {recent.map(entry => (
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
                  {formatDateTime(entry.occurredAt)}
                </Text>
              </View>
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
  kicker: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  balance: {
    fontFamily: font.display,
    fontSize: fontSizes.xxl,
    fontWeight: fontWeights.semibold,
    letterSpacing: -0.5,
    marginTop: spacing.sm,
  },
  panel: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: spacing.sm,
    padding: spacing.lg,
  },
  panelText: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    marginTop: spacing.xs,
  },
  panelRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  lockText: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
  },
  track: {
    borderRadius: borderRadius.sm,
    height: grid.two,
    marginTop: grid.two,
    overflow: 'hidden',
  },
  fill: {
    height: grid.two,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  action: {
    alignItems: 'center',
    borderRadius: borderRadius.md,
    flex: 1,
    paddingVertical: spacing.sm,
  },
  actionContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  actionText: {
    color: '#FFFFFF',
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  actionTextDark: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
  },
  section: {
    fontFamily: font.family,
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
    letterSpacing: 1.5,
    marginTop: spacing.xl,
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
});