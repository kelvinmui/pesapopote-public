import React from 'react';
import {Text, type StyleProp, type TextStyle} from 'react-native';
import Svg, {Circle, Path} from 'react-native-svg';

import {color, font} from '../theme';

/** Stencil "P" from Bespoke Stencil Extrabold, outlined so the mark needs no font. */
const P =
  'M55.27 87.77Q55.27 84.78 53.74 83.35Q52.21 81.92 49.63 81.92H32.83V72.54Q40.45 71.72 47.93 71.72Q58.94 71.72 64.25 76.04Q69.55 80.36 69.55 87.7Q69.55 95.12 64.62 99.6Q59.69 104.09 50.1 104.43H49.9V94.16H50.1Q52.55 93.89 53.91 92.19Q55.27 90.49 55.27 87.77ZM32.83 120.14V84.64H47.11V120.14Z';

/** Jar, coin and stencil P. Drawn on a 100×130 grid. */
export function LogoMark({width, jar = color.udongo, letter = color.cream}: {width: number; jar?: string; letter?: string}) {
  return (
    <Svg width={width} height={(width * 130) / 100} viewBox="0 0 100 130">
      <Circle cx={50} cy={15} r={12} fill={color.zafarani} />
      <Path d="M10 130V70a40 40 0 0 1 80 0v60z" fill={jar} />
      <Path d={P} fill={letter} />
    </Svg>
  );
}

/** "pesapopote" wordmark with the "pot" picked out. */
export function Wordmark({size, textColor, potColor, style}: {size: number; textColor: string; potColor: string; style?: StyleProp<TextStyle>}) {
  return (
    <Text
      allowFontScaling={false}
      accessibilityLabel="Pesapopote"
      style={[{fontFamily: font.logo, fontSize: size, lineHeight: size * 1.1, letterSpacing: -0.035 * size, color: textColor}, style]}>
      pesapo<Text style={{color: potColor}}>pot</Text>e
    </Text>
  );
}
