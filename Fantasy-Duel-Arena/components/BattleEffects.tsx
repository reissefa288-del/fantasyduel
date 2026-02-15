import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  withSpring,
  runOnJS,
  Easing,
} from 'react-native-reanimated';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface DamagePopupProps {
  damage: number;
  x: number;
  y: number;
  type: 'damage' | 'heal' | 'critical' | 'blocked';
  onComplete: () => void;
}

export function DamagePopup({ damage, x, y, type, onComplete }: DamagePopupProps) {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.3);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 150 });
    scale.value = withSequence(
      withSpring(1.4, { damping: 8, stiffness: 200 }),
      withTiming(1, { duration: 200 }),
    );
    translateY.value = withTiming(-60, { duration: 1200, easing: Easing.out(Easing.quad) });
    opacity.value = withDelay(800, withTiming(0, { duration: 400 }, () => {
      runOnJS(onComplete)();
    }));
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { scale: scale.value },
    ],
    opacity: opacity.value,
  }));

  const color = type === 'heal' ? '#10b981' : type === 'blocked' ? '#94a3b8' : type === 'critical' ? '#f59e0b' : '#ef4444';
  const prefix = type === 'heal' ? '+' : type === 'blocked' ? '' : '-';
  const label = type === 'blocked' ? 'BLOCKED' : `${prefix}${damage}`;

  return (
    <Animated.View style={[styles.damagePopup, { left: x - 30, top: y - 20 }, animStyle]}>
      <Text style={[styles.damageText, { color }]}>{label}</Text>
    </Animated.View>
  );
}

interface AttackLineProps {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  onComplete: () => void;
}

export function AttackLine({ fromX, fromY, toX, toY, color, onComplete }: AttackLineProps) {
  const progress = useSharedValue(0);
  const opacity = useSharedValue(1);
  const glowScale = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 300, easing: Easing.bezier(0.4, 0, 0.2, 1) });
    glowScale.value = withDelay(250, withSequence(
      withSpring(1.5, { damping: 6 }),
      withTiming(0, { duration: 200 }),
    ));
    opacity.value = withDelay(500, withTiming(0, { duration: 200 }, () => {
      runOnJS(onComplete)();
    }));
  }, []);

  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx) * (180 / Math.PI);

  const lineStyle = useAnimatedStyle(() => ({
    width: dist * progress.value,
    opacity: opacity.value,
    transform: [{ rotate: `${angle}deg` }],
  }));

  const impactStyle = useAnimatedStyle(() => ({
    transform: [{ scale: glowScale.value }],
    opacity: glowScale.value > 0 ? 1 : 0,
  }));

  return (
    <>
      <Animated.View
        style={[
          styles.attackLine,
          {
            left: fromX,
            top: fromY,
            height: 3,
            backgroundColor: color,
            transformOrigin: 'left center',
            shadowColor: color,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.8,
            shadowRadius: 8,
          },
          lineStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.impactGlow,
          { left: toX - 25, top: toY - 25, backgroundColor: color },
          impactStyle,
        ]}
      />
    </>
  );
}

interface ScreenFlashProps {
  color: string;
  onComplete: () => void;
}

export function ScreenFlash({ color, onComplete }: ScreenFlashProps) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    opacity.value = withSequence(
      withTiming(0.4, { duration: 80 }),
      withTiming(0, { duration: 300 }, () => {
        runOnJS(onComplete)();
      }),
    );
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[styles.screenFlash, { backgroundColor: color }, style]} />
  );
}

interface ShatterEffectProps {
  x: number;
  y: number;
  color: string;
  onComplete: () => void;
}

function ShatterParticle({ x, y, color, delay, dirX, dirY }: {
  x: number; y: number; color: string; delay: number; dirX: number; dirY: number;
}) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);
  const rotate = useSharedValue(0);

  useEffect(() => {
    translateX.value = withDelay(delay, withTiming(dirX * (40 + Math.random() * 60), { duration: 600 }));
    translateY.value = withDelay(delay, withTiming(dirY * (30 + Math.random() * 50), { duration: 600 }));
    rotate.value = withDelay(delay, withTiming(Math.random() * 360, { duration: 600 }));
    opacity.value = withDelay(delay + 300, withTiming(0, { duration: 300 }));
  }, []);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { rotate: `${rotate.value}deg` },
    ],
    opacity: opacity.value,
  }));

  const size = 4 + Math.random() * 8;

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          backgroundColor: color,
          borderRadius: 2,
        },
        style,
      ]}
    />
  );
}

export function ShatterEffect({ x, y, color, onComplete }: ShatterEffectProps) {
  const particles = React.useMemo(() => {
    const arr = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      arr.push({
        id: i,
        dirX: Math.cos(angle),
        dirY: Math.sin(angle),
        delay: Math.random() * 50,
      });
    }
    return arr;
  }, []);

  useEffect(() => {
    const timer = setTimeout(onComplete, 900);
    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      {particles.map(p => (
        <ShatterParticle
          key={p.id}
          x={x}
          y={y}
          color={color}
          delay={p.delay}
          dirX={p.dirX}
          dirY={p.dirY}
        />
      ))}
    </>
  );
}

interface CardAttackAnimProps {
  direction: 'up' | 'down';
  onComplete: () => void;
}

export function CardAttackPulse({ direction, onComplete }: CardAttackAnimProps) {
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);

  useEffect(() => {
    const moveDir = direction === 'up' ? -1 : 1;
    scale.value = withSequence(
      withTiming(1.15, { duration: 150 }),
      withTiming(1, { duration: 100 }),
    );
    translateY.value = withSequence(
      withTiming(moveDir * 20, { duration: 150 }),
      withSpring(0, { damping: 12 }, () => {
        runOnJS(onComplete)();
      }),
    );
  }, []);

  const style = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateY: translateY.value },
    ],
  }));

  return style;
}

interface SpellEffectProps {
  type: 'heal' | 'bolt' | 'surge';
  x: number;
  y: number;
  onComplete: () => void;
}

export function SpellEffect({ type, x, y, onComplete }: SpellEffectProps) {
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);
  const rotate = useSharedValue(0);

  useEffect(() => {
    scale.value = withSequence(
      withSpring(1.5, { damping: 6, stiffness: 150 }),
      withDelay(300, withTiming(2, { duration: 300 })),
    );
    opacity.value = withSequence(
      withTiming(0.9, { duration: 200 }),
      withDelay(400, withTiming(0, { duration: 300 }, () => {
        runOnJS(onComplete)();
      })),
    );
    rotate.value = withTiming(180, { duration: 800 });
  }, []);

  const style = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { rotate: `${rotate.value}deg` },
    ],
    opacity: opacity.value,
  }));

  const color = type === 'heal' ? '#10b981' : type === 'bolt' ? '#8b5cf6' : '#f59e0b';
  const iconName = type === 'heal' ? 'heart' : type === 'bolt' ? 'flash' : 'arrow-up';

  return (
    <Animated.View style={[styles.spellEffect, { left: x - 30, top: y - 30 }, style]}>
      <View style={[styles.spellCircle, { borderColor: color, shadowColor: color }]}>
        <Ionicons name={iconName as any} size={24} color={color} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  damagePopup: {
    position: 'absolute',
    zIndex: 1000,
    alignItems: 'center',
    width: 60,
  },
  damageText: {
    fontSize: 22,
    fontFamily: 'Cinzel_700Bold',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 4,
  },
  attackLine: {
    position: 'absolute',
    zIndex: 999,
    borderRadius: 2,
  },
  impactGlow: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    zIndex: 998,
    opacity: 0.6,
  },
  screenFlash: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2000,
  },
  spellEffect: {
    position: 'absolute',
    width: 60,
    height: 60,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spellCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
  },
});
