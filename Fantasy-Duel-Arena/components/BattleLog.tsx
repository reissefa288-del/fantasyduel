import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Colors from '@/constants/colors';

interface BattleLogProps {
  message: string;
  phase: string;
}

export default function BattleLog({ message, phase }: BattleLogProps) {
  const phaseLabel = phase === 'draw' ? 'DRAW' 
    : phase === 'main' ? 'MAIN' 
    : phase === 'battle' ? 'BATTLE' 
    : phase === 'end' ? 'END' 
    : phase === 'enemyTurn' ? 'ENEMY' 
    : phase === 'gameOver' ? 'GAME OVER' : '';

  const phaseColor = phase === 'battle' ? '#ef4444' 
    : phase === 'enemyTurn' ? '#ef4444' 
    : phase === 'gameOver' ? '#f59e0b' 
    : '#06b6d4';

  return (
    <View style={styles.container}>
      <View style={[styles.phaseTag, { backgroundColor: phaseColor }]}>
        <Text style={styles.phaseText}>{phaseLabel}</Text>
      </View>
      <Text style={styles.message} numberOfLines={2}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  phaseTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  phaseText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '800' as const,
    letterSpacing: 1,
  },
  message: {
    color: '#fbbf24',
    fontSize: 10,
    fontFamily: 'Cinzel_400Regular',
    flex: 1,
  },
});
