import React, {useEffect, useRef} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet, Text} from 'react-native';

import {font} from '../theme';

/**
 * Animated brand splash. iOS launch storyboards are static snapshots, so the
 * storyboard (deep green + wordmark) acts as frame one and this overlay plays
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
      <Animated.Text
        style={[
          styles.wordmark,
          {
            opacity: wordmark,
            transform: [
              {
                scale: wordmark.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.94, 1],
                }),
              },
            ],
          },
        ]}>
        Pesapopote
      </Animated.Text>
      <Animated.Text
        style={[
          styles.tagline,
          {
            opacity: tagline,
            transform: [
              {
                translateY: tagline.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          },
        ]}>
        SAVE TOWARD WHAT MATTERS
      </Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    backgroundColor: '#0C3B2E',
    justifyContent: 'center',
  },
  wordmark: {
    color: '#FFFFFF',
    fontFamily: font.display,
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  tagline: {
    color: '#CCEEDC',
    fontFamily: font.family,
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 2,
    marginTop: 8,
  },
});
