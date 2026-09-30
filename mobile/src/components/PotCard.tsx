import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {Lock, LockOpen, Target, Wallet} from 'lucide-react-native';

import type {Pot} from '../api/client';
import {formatMinorUnits, formatUnlockDate} from '../api/format';
import type {Palette} from '../theme';
import {borderRadius, font, fontSizes, fontWeights, grid, spacing} from '../theme';

function TypeIcon({palette, type}: {palette: Palette; type: Pot['type']}) {
  if (type === 'TARGET') {
    return <Target color={palette.textSecondary} size={18} />;
  }
  if (type === 'LOCKED') {
    return <Lock color={palette.textSecondary} size={18} />;
  }
  return <Wallet color={palette.textSecondary} size={18} />;
}

export function typeLabel(type: Pot['type']): string {
  if (type === 'FLEXIBLE') {
    return 'Flexible';
  }
  if (type === 'TARGET') {
    return 'Target';
  }
  return 'Locked';
}

export function PotCard({
  palette,
  pot,
  onPress,
}: {
  palette: Palette;
  pot: Pot;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[
        styles.card,
        {backgroundColor: palette.surfaceRaised, borderColor: palette.borderDefault},
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${pot.name} pot`}>
      <View style={styles.row}>
        <View style={styles.titleRow}>
          <TypeIcon palette={palette} type={pot.type} />
          <Text style={[styles.name, {color: palette.textPrimary}]}>{pot.name}</Text>
        </View>
        <Text style={[styles.type, {color: palette.textSecondary}]}>{typeLabel(pot.type)}</Text>
      </View>
      {pot.type === 'TARGET' && pot.targetAmountMinor ? (
        <View style={styles.targetBlock}>
          <Text style={[styles.balance, {color: palette.textPrimary}]}>
            {formatMinorUnits(pot.balanceMinor)} / {formatMinorUnits(pot.targetAmountMinor)}
          </Text>
          <View style={[styles.track, {backgroundColor: palette.borderDefault}]}>
            <View
              style={[
                styles.fill,
                {backgroundColor: palette.accent, width: `${Math.min(pot.progress ?? 0, 100)}%`},
              ]}
            />
          </View>
          <Text style={[styles.meta, {color: palette.textSecondary}]}>
            {pot.progress ?? 0}%{pot.goalReached ? ' · Goal reached 🎉' : ''}
          </Text>
          {pot.pacing ? (
            <Text style={[styles.meta, {color: palette.textSecondary}]}>
              {formatMinorUnits(pot.pacing.weeklyMinor)}/week to reach your goal
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.balance, {color: palette.textPrimary}]}>
          {formatMinorUnits(pot.balanceMinor)}
        </Text>
      )}
      {pot.type === 'LOCKED' && pot.unlockAt ? (
        <View style={styles.lockRow}>
          {pot.locked ? (
            <Lock color={palette.textSecondary} size={13} />
          ) : (
            <LockOpen color={palette.accent} size={13} />
          )}
          <Text style={[styles.lockText, {color: palette.textSecondary}]}>
            {pot.locked ? ` Until ${formatUnlockDate(pot.unlockAt)}` : 'Unlocked'}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    marginTop: grid.two,
    padding: spacing.lg,
  },
  row: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  name: {
    fontFamily: font.family,
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.medium,
  },
  type: {
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.regular,
  },
  balance: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.semibold,
    marginTop: spacing.sm,
  },
  targetBlock: {
    marginTop: spacing.xs,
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
  meta: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    marginTop: spacing.xs,
  },
  lockRow: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  lockText: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
  },
});