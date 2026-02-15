import React from 'react';
import { View, Text, Pressable, StyleSheet, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Colors from '@/constants/colors';
import { CardData } from '@/lib/gameData';

interface ModeModalProps {
  visible: boolean;
  card: CardData | null;
  onSelect: (mode: 'attack' | 'defense') => void;
  onCancel: () => void;
}

export default function ModeModal({ visible, card, onSelect, onCancel }: ModeModalProps) {
  if (!card) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <Text style={styles.title}>Choose Position</Text>
          <Text style={styles.cardName}>{card.name}</Text>

          <View style={styles.buttonsRow}>
            <Pressable
              style={({ pressed }) => [styles.modeBtn, styles.attackBtn, pressed && styles.pressed]}
              onPress={() => onSelect('attack')}
            >
              <Ionicons name="flash" size={28} color="#f59e0b" />
              <Text style={styles.modeBtnLabel}>Attack</Text>
              <Text style={styles.modeValue}>ATK {card.attack}</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.modeBtn, styles.defenseBtn, pressed && styles.pressed]}
              onPress={() => onSelect('defense')}
            >
              <Ionicons name="shield" size={28} color="#3b82f6" />
              <Text style={styles.modeBtnLabel}>Defense</Text>
              <Text style={styles.modeValue}>DEF {card.defense}</Text>
            </Pressable>
          </View>

          <Pressable style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  modal: {
    backgroundColor: '#1a1028',
    borderRadius: 16,
    padding: 20,
    width: 280,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: 'center' as const,
  },
  title: {
    color: '#e2e8f0',
    fontSize: 16,
    fontFamily: 'Cinzel_700Bold',
    marginBottom: 4,
  },
  cardName: {
    color: '#f59e0b',
    fontSize: 13,
    fontFamily: 'Cinzel_400Regular',
    marginBottom: 16,
  },
  buttonsRow: {
    flexDirection: 'row' as const,
    gap: 12,
    marginBottom: 16,
  },
  modeBtn: {
    width: 110,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center' as const,
    gap: 4,
  },
  attackBtn: {
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderColor: '#f59e0b',
  },
  defenseBtn: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderColor: '#3b82f6',
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.95 }],
  },
  modeBtnLabel: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '700' as const,
  },
  modeValue: {
    color: '#94a3b8',
    fontSize: 10,
  },
  cancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  cancelText: {
    color: '#94a3b8',
    fontSize: 12,
  },
});
