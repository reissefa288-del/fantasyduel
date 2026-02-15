import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, withSequence } from 'react-native-reanimated';
import cardImages from '@/lib/cardImages';

interface HPBarProps {
  hp: number;
  maxHP: number;
  name: string;
  isEnemy?: boolean;
  flash?: boolean;
}

export default function HPBar({ hp, maxHP, name, isEnemy = false, flash = false }: HPBarProps) {
  const ratio = Math.max(0, hp / maxHP);
  const barColor = ratio > 0.5 ? '#10b981' : ratio > 0.25 ? '#f59e0b' : '#ef4444';

  const containerAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: flash
          ? withSequence(
              withTiming(-5, { duration: 50 }),
              withTiming(5, { duration: 50 }),
              withTiming(-3, { duration: 50 }),
              withTiming(0, { duration: 50 }),
            )
          : 0,
      },
    ],
  }));

  return (
    <Animated.View style={[styles.container, containerAnimStyle]}>
      {isEnemy && (
        <View style={styles.avatarContainer}>
          <Image source={cardImages.avatarEnemy} style={styles.avatar} resizeMode="cover" />
        </View>
      )}
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={[styles.hpText, { color: barColor }]}>{hp}/{maxHP}</Text>
        </View>
        <View style={styles.barBg}>
          <View style={[styles.barFill, { width: `${ratio * 100}%`, backgroundColor: barColor }]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
  },
  avatarContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#ef4444',
    overflow: 'hidden',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  info: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
    marginBottom: 2,
  },
  name: {
    color: '#e2e8f0',
    fontSize: 11,
    fontFamily: 'Cinzel_700Bold',
  },
  hpText: {
    fontSize: 11,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums' as const],
  },
  barBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
});
