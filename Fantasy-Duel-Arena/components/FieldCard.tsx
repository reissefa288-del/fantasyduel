import React, { useEffect } from 'react';
import { View, Pressable, StyleSheet, Platform } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withSpring,
  withRepeat,
  Easing,
} from 'react-native-reanimated';
import GameCard, { EmptySlot } from '@/components/GameCard';
import { CardData } from '@/lib/gameData';

interface FieldCardWrapperProps {
  card: CardData | null;
  index: number;
  isEnemy: boolean;
  selected: boolean;
  targetable: boolean;
  attacking: boolean;
  beingAttacked: boolean;
  destroying: boolean;
  onPress: () => void;
  disabled: boolean;
  onLayout?: (index: number, x: number, y: number, w: number, h: number) => void;
}

export default function FieldCardWrapper({
  card,
  index,
  isEnemy,
  selected,
  targetable,
  attacking,
  beingAttacked,
  destroying,
  onPress,
  disabled,
  onLayout,
}: FieldCardWrapperProps) {
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);
  const glowPulse = useSharedValue(0);
  const shakeX = useSharedValue(0);

  useEffect(() => {
    if (attacking) {
      const dir = isEnemy ? 1 : -1;
      const attackDistance = 150; // Move closer to the target card
      scale.value = withSequence(
        withTiming(1.2, { duration: 150 }),
        withTiming(1, { duration: 100 }),
      );
      translateY.value = withSequence(
        withTiming(dir * attackDistance, { duration: 300, easing: Easing.bezier(0.4, 0, 0.2, 1) }),
        withSpring(0, { damping: 12, stiffness: 200 }),
      );
    }
  }, [attacking]);

  useEffect(() => {
    if (beingAttacked) {
      shakeX.value = withSequence(
        withTiming(-8, { duration: 40 }),
        withTiming(8, { duration: 40 }),
        withTiming(-6, { duration: 40 }),
        withTiming(6, { duration: 40 }),
        withTiming(-3, { duration: 40 }),
        withTiming(0, { duration: 40 }),
      );
      scale.value = withSequence(
        withTiming(0.9, { duration: 100 }),
        withTiming(1, { duration: 150 }),
      );
    }
  }, [beingAttacked]);

  useEffect(() => {
    if (destroying) {
      scale.value = withSequence(
        withTiming(1.1, { duration: 100 }),
        withTiming(0, { duration: 400, easing: Easing.bezier(0.4, 0, 1, 1) }),
      );
      opacity.value = withTiming(0, { duration: 500 });
    } else {
      scale.value = withTiming(1, { duration: 200 });
      opacity.value = withTiming(1, { duration: 200 });
    }
  }, [destroying]);

  useEffect(() => {
    if (targetable) {
      glowPulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 600 }),
          withTiming(0.3, { duration: 600 }),
        ),
        -1,
        true,
      );
    } else {
      glowPulse.value = withTiming(0, { duration: 200 });
    }
  }, [targetable]);

  const wrapperStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateY: translateY.value },
      { translateX: shakeX.value },
    ],
    opacity: opacity.value,
  }));

  const targetGlowStyle = useAnimatedStyle(() => ({
    opacity: glowPulse.value,
  }));

  const handleLayout = (e: any) => {
    if (onLayout) {
      const { x, y, width: w, height: h } = e.nativeEvent.layout;
      try {
        if (e.target && typeof e.target.measureInWindow === 'function') {
          e.target.measureInWindow((mx: number, my: number, mw: number, mh: number) => {
            if (mx !== undefined) {
              onLayout(index, mx, my, mw, mh);
            } else {
              onLayout(index, x, y, w, h);
            }
          });
        } else {
          onLayout(index, x, y, w, h);
        }
      } catch {
        onLayout(index, x, y, w, h);
      }
    }
  };

  if (!card) {
    return (
      <View style={styles.slotWrapper} onLayout={handleLayout}>
        <EmptySlot onPress={onPress} disabled={disabled} />
      </View>
    );
  }

  return (
    <View style={styles.slotWrapper} onLayout={handleLayout}>
      <Animated.View style={wrapperStyle}>
        <Pressable onPress={onPress}>
          <GameCard
            card={card}
            isFieldCard
            isEnemy={isEnemy}
            compact
            faceDown={!!card.faceDown}
            selected={selected}
          />
        </Pressable>
        {targetable && (
          <Animated.View style={[styles.targetGlow, targetGlowStyle]} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slotWrapper: {
    alignItems: 'center' as const,
    position: 'relative' as const,
  },
  targetGlow: {
    position: 'absolute' as const,
    top: -4,
    left: -4,
    right: -4,
    bottom: -4,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#ef4444',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
    ...Platform.select({
      android: { elevation: 8 },
      default: {},
    }),
  },
});
