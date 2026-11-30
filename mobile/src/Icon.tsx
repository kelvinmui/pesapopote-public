import React from 'react';
import Svg, {Path} from 'react-native-svg';
import {ICONS, type IconName} from './icons';
import {color as palette} from './theme';

export function Icon({name, size = 22, color = palette.ink, strokeWidth = 2.2}: {name: IconName; size?: number; color?: string; strokeWidth?: number}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={ICONS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/** Android back arrow; iOS uses ICONS.back */
export const ANDROID_BACK = 'M20 12H5M11 5l-7 7 7 7';
