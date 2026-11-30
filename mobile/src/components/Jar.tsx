import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';

import type {Pot} from '../api/client';
import {potVisual} from '../data/visual';
import {Icon} from '../Icon';
import {arch, color, font} from '../theme';
import {T} from './kit';

/**
 * A pot drawn as a jar. `size="home"` is the 146×212 carousel jar;
 * `size="grid"` is the Pots-tab jar (220 high, fills its column, shows the type caps).
 */
export function Jar({pot, size, width, onPress}: {pot: Pot; size: 'home' | 'grid'; width: number; onPress: () => void}) {
  const v = potVisual(pot);
  const grid = size === 'grid';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${pot.name}, KES ${v.bal}, ${v.meta}`}
      style={[
        styles.jar,
        arch(width),
        {width, height: grid ? 220 : 212, backgroundColor: v.bg, paddingHorizontal: grid ? 16 : 14, paddingBottom: grid ? 16 : 14},
      ]}>
      <View style={[styles.fill, {height: `${v.fill}%`}]} />
      <View style={{marginTop: grid ? 26 : 24, alignSelf: 'center'}}>
        <Icon name={v.icon} size={grid ? 26 : 24} color={v.fg} />
      </View>
      <View style={styles.text}>
        {grid ? <T style={[styles.caps, {color: v.fg}]}>{v.typeCaps}</T> : null}
        <T numberOfLines={2} style={[grid ? styles.nameGrid : styles.name, {color: v.fg}]}>
          {pot.name}
        </T>
        <T numberOfLines={1} adjustsFontSizeToFit style={[grid ? styles.balGrid : styles.bal, {color: v.fg}]}>
          {v.bal}
        </T>
        <T numberOfLines={1} style={[grid ? styles.metaGrid : styles.meta, {color: v.fg}]}>
          {v.meta}
        </T>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  jar: {overflow: 'hidden'},
  fill: {position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.potFill},
  text: {marginTop: 'auto'},
  caps: {fontFamily: font.bodyBold, fontSize: 10, lineHeight: 10, letterSpacing: 1.4, opacity: 0.85},
  name: {fontFamily: font.bodyBold, fontSize: 14, lineHeight: 16.8},
  nameGrid: {fontFamily: font.bodyBold, fontSize: 15, lineHeight: 18, marginTop: 6},
  bal: {fontFamily: font.display, fontSize: 24, lineHeight: 24, letterSpacing: -0.48, marginTop: 6},
  balGrid: {fontFamily: font.display, fontSize: 26, lineHeight: 26, letterSpacing: -0.52, marginTop: 6},
  meta: {fontFamily: font.bodySemi, fontSize: 11, lineHeight: 11, opacity: 0.9, marginTop: 8},
  metaGrid: {fontFamily: font.bodySemi, fontSize: 11.5, lineHeight: 11.5, opacity: 0.9, marginTop: 8},
});
