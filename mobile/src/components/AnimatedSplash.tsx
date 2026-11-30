import React, {useEffect, useRef} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet} from 'react-native';

import {color} from '../theme';
import {LogoMark, Wordmark} from './Logo';

/**
 * Animated brand splash. iOS launch storyboards are static snapshots, so the
 * storyboard (ink + centred mark) acts as frame one and this overlay plays
 * the motion on top, then fades away to reveal the app.
 *
 * Transform + opacity only, ease-out entrances, ~1.2s total. Skipped quickly
 * when the OS reduce-motion setting is on.
 */
export function AnimatedSplash({onDone}: {onDone: () => void}) {
  const wordmark = useRef(new Animated.Value(0)).current;
  const tagline = useRef(new Animated.Value(0)).current;
  const container = useRef(new Animated.Value(1)).current;
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let cancelled = false;
    const finish = () => {
      if (!cancelled) {
        done.current();
      }
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (cancelled) {
        return;
      }
      if (reduce) {
        finish();
        return;
      }
      Animated.sequence([
        Animated.parallel([
          Animated.timing(wordmark, {
            toValue: 1,
            duration: 240,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(tagline, {
            toValue: 1,
            duration: 220,
            delay: 120,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.delay(450),
        Animated.timing(container, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({finished}) => {
        if (finished) {
          finish();
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [container, tagline, wordmark]);

  return (
    <Animated.View style={[styles.container, {opacity: container}]}>
      <Animated.View
        style={{
          opacity: wordmark,
          transform: [{scale: wordmark.interpolate({inputRange: [0, 1], outputRange: [0.94, 1]})}],
        }}>
        <LogoMark width={92} />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          top: '50%',
          marginTop: 80,
          opacity: tagline,
          transform: [{translateY: tagline.interpolate({inputRange: [0, 1], outputRange: [8, 0]})}],
        }}>
        <Wordmark size={36} textColor={color.cream} potColor={color.udongoOnInk} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    backgroundColor: color.ink,
    justifyContent: 'center',
  },
});
