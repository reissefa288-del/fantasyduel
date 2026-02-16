import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Colors from '@/constants/colors';

interface BattleLogProps {
  message: string;
  phase: string;
}

export default function BattleLog({ message, phase }: BattleLogProps) {
  const phaseLabel = phase === 'cekme' ? 'ÇEKME' 
    : phase === 'ana' ? 'ANA' 
    : phase === 'savas' ? 'SAVAŞ' 
    : phase === 'son' ? 'SON' 
    : phase === 'dusmanSirasi' ? 'DÜŞMAN' 
    : phase === 'oyunBitti' ? 'OYUN BİTTİ' : '';

  const phaseColor = phase === 'savas' ? '#ef4444' 
    : phase === 'dusmanSirasi' ? '#ef4444' 
    : phase === 'oyunBitti' ? '#f59e0b' 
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
    backgroundColor: 'rgba(15, 10, 30, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.4)',
    shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 8,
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
