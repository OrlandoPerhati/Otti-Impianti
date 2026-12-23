import React, {
  PropsWithChildren,
  useEffect,
  useRef
} from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  View
} from 'react-native';
import { useLanguage } from '@/context/LanguageContext';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';

const ACTION_WIDTH = 64;
const OPEN_DISTANCE = 16;
const VELOCITY_THRESHOLD = 0.12;

export function SwipeDeleteRow({
  children,
  onDelete,
  disabled = false
}: PropsWithChildren<{
  onDelete: () => void;
  disabled?: boolean;
}>) {
  const styles = useStyles();
  const { language } = useLanguage();

  const translateX = useRef(new Animated.Value(0)).current;
  const currentX = useRef(0);
  const gestureStartX = useRef(0);

  useEffect(() => {
    const listenerId = translateX.addListener(({ value }) => {
      currentX.current = value;
    });

    return () => {
      translateX.removeListener(listenerId);
    };
  }, [translateX]);

  function animateTo(value: number) {
    Animated.timing(translateX, {
      toValue: value,
      duration: 145,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start();
  }

  function open() {
    animateTo(-ACTION_WIDTH);
  }

  function close() {
    animateTo(0);
  }

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,

      onMoveShouldSetPanResponderCapture: (_, gesture) => {
        if (disabled) return false;

        const horizontal = Math.abs(gesture.dx);
        const vertical = Math.abs(gesture.dy);

        // Claim even a fairly small horizontal swipe, but leave vertical
        // scrolling alone.
        return horizontal >= 4 && horizontal > vertical + 2;
      },

      onMoveShouldSetPanResponder: (_, gesture) => {
        if (disabled) return false;

        const horizontal = Math.abs(gesture.dx);
        const vertical = Math.abs(gesture.dy);

        return horizontal >= 4 && horizontal > vertical + 2;
      },

      onPanResponderGrant: () => {
        translateX.stopAnimation((value) => {
          currentX.current = value;
          gestureStartX.current = value;
        });
      },

      onPanResponderMove: (_, gesture) => {
        const next = Math.max(
          -ACTION_WIDTH,
          Math.min(0, gestureStartX.current + gesture.dx)
        );

        translateX.setValue(next);
      },

      onPanResponderRelease: (_, gesture) => {
        const finalX = Math.max(
          -ACTION_WIDTH,
          Math.min(0, gestureStartX.current + gesture.dx)
        );

        // A quick flick works even with a short travel distance.
        if (gesture.vx <= -VELOCITY_THRESHOLD) {
          open();
          return;
        }

        if (gesture.vx >= VELOCITY_THRESHOLD) {
          close();
          return;
        }

        // Otherwise, only a short 16 px reveal is enough to snap open.
        if (finalX <= -OPEN_DISTANCE) {
          open();
        } else {
          close();
        }
      },

      onPanResponderTerminationRequest: () => false,

      onPanResponderTerminate: () => {
        if (currentX.current <= -OPEN_DISTANCE) {
          open();
        } else {
          close();
        }
      },

      onShouldBlockNativeResponder: () => true
    })
  ).current;

  const actionOpacity = translateX.interpolate({
    inputRange: [-ACTION_WIDTH, -10, 0],
    outputRange: [1, 0.65, 0],
    extrapolate: 'clamp'
  });

  const actionScale = translateX.interpolate({
    inputRange: [-ACTION_WIDTH, -10, 0],
    outputRange: [1, 0.9, 0.82],
    extrapolate: 'clamp'
  });

  function deletePressed() {
    close();
    onDelete();
  }

  return (
    <View style={styles.wrapper}>
      <Animated.View
        pointerEvents="box-none"
        style={[
          styles.actionRail,
          {
            opacity: actionOpacity,
            transform: [{ scale: actionScale }]
          }
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={language === 'it' ? 'Elimina report' : 'Delete report'}
          disabled={disabled}
          onPress={deletePressed}
          hitSlop={8}
          style={({ pressed }) => [
            styles.deleteCircle,
            pressed && styles.deletePressed,
            disabled && styles.disabled
          ]}
        >
          <TrashIcon />
        </Pressable>
      </Animated.View>

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.foreground,
          {
            transform: [{ translateX }]
          }
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

function TrashIcon() {
  const styles = useStyles();

  return (
    <View style={styles.icon}>
      <View style={styles.handle} />
      <View style={styles.lid} />
      <View style={styles.bin}>
        <View style={styles.binLine} />
        <View style={styles.binLine} />
      </View>
    </View>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  wrapper: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
    borderRadius: 22
  },

  actionRail: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1
  },

  foreground: {
    width: '100%',
    backgroundColor: 'transparent',
    zIndex: 2
  },

  deleteCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center'
  },

  deletePressed: {
    opacity: 0.78,
    transform: [{ scale: 0.93 }]
  },

  disabled: {
    opacity: 0.4
  },

  icon: {
    width: 21,
    height: 23,
    alignItems: 'center'
  },

  handle: {
    width: 8,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.cream,
    marginBottom: 2
  },

  lid: {
    width: 20,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.cream,
    marginBottom: 3
  },

  bin: {
    width: 15,
    height: 16,
    borderWidth: 2,
    borderTopWidth: 0,
    borderColor: colors.cream,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    paddingTop: 3
  },

  binLine: {
    width: 2,
    height: 9,
    borderRadius: 1,
    backgroundColor: colors.cream
  }
}));
