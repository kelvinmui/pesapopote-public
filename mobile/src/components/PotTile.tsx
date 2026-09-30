import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {Lock, LockOpen, Target, Wallet} from 'lucide-react-native';

import type {Pot} from '../api/client';
import {formatMinorUnits, formatUnlockDate} from '../api/format';
import type {Palette} from '../theme';
import {borderRadius, font, fontSizes, fontWeights, spacing} from '../theme';
import {typeLabel} from './PotCard';

export type TileColors = {background: string; ink: string};

function TypeIcon({color, type}: {color: string; type: Pot['type']}) {
  if (type === 'TARGET') {
    return <Target color={color} size={20} />;
  }
  if (type === 'LOCKED') {
    return <Lock color={color} size={20} />;
  }
  return <Wallet color={color} size={20} />;
}

export function PotTile({
  palette,
  pot,
  colors,
  onPress,
}: {
  palette: Palette;
  pot: Pot;
  colors: TileColors;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.tile, {backgroundColor: colors.background}]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${pot.name} pot`}>
      <View style={styles.top}>
        <TypeIcon color={colors.ink} type={pot.type} />
        <Text style={[styles.type, {color: colors.ink}]}>{typeLabel(pot.type)}</Text>
      </View>
      <Text style={[styles.name, {color: palette.textPrimary}]} numberOfLines={2}>
        {pot.name}
      </Text>
      <Text style={[styles.balance, {color: palette.textPrimary}]} numberOfLines={1}>
        {formatMinorUnits(pot.balanceMinor)}
      </Text>
      {pot.type === 'TARGET' && pot.targetAmountMinor ? (
        <View>
          <View style={[styles.track, {backgroundColor: 'rgba(0, 0, 0, 0.10)'}]}>
            <View
              style={[
                styles.fill,
                {backgroundColor: colors.ink, width: `${Math.min(pot.progress ?? 0, 100)}%`},
              ]}
            />
          </View>
          <Text style={[styles.meta, {color: colors.ink}]}>{pot.progress ?? 0}%</Text>
        </View>
      ) : null}
      {pot.type === 'LOCKED' && pot.unlockAt ? (
        <View style={styles.lockRow}>
          {pot.locked ? (
            <Lock color={colors.ink} size={12} />
          ) : (
            <LockOpen color={colors.ink} size={12} />
          )}
          <Text style={[styles.lockText, {color: colors.ink}]} numberOfLines={1}>
            {pot.locked ? formatUnlockDate(pot.unlockAt) : 'Unlocked'}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: borderRadius.lg,
    flex: 1,
    minHeight: 168,
    padding: spacing.lg,
  },
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  type: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
  },
  name: {
    fontFamily: font.family,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    marginTop: spacing.sm,
  },
  balance: {
    fontFamily: font.display,
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.semibold,
    marginTop: spacing.xs,
  },
  track: {
    borderRadius: 4,
    height: 6,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
  },
  meta: {
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.semibold,
    marginTop: spacing.xs,
  },
  lockRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  lockText: {
    flex: 1,
    fontFamily: font.family,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.medium,
  },
});
