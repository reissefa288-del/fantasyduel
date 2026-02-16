import React from 'react';
import { View, Text, Pressable, StyleSheet, Image, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  withTiming,
  withSpring,
  withSequence,
  useSharedValue,
  withRepeat,
} from 'react-native-reanimated';
import { CardData, getRarityColor, getRarityGlow, getCardTypeColor } from '@/lib/gameData';
import cardImages from '@/lib/cardImages';
import Colors from '@/constants/colors';

interface GameCardProps {
  card: CardData;
  onPress?: () => void;
  selected?: boolean;
  isFieldCard?: boolean;
  isEnemy?: boolean;
  disabled?: boolean;
  compact?: boolean;
  destroying?: boolean;
  faceDown?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function GameCard({
  card,
  onPress,
  selected = false,
  isFieldCard = false,
  isEnemy = false,
  disabled = false,
  compact = false,
  destroying = false,
  faceDown = false,
}: GameCardProps) {
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const glowOpacity = useSharedValue(selected ? 1 : 0);

  React.useEffect(() => {
    glowOpacity.value = withTiming(selected ? 1 : 0, { duration: 200 });
    translateY.value = withSpring(selected ? -15 : 0, { damping: 15 });
  }, [selected]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: translateY.value }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const handlePressIn = () => {
    if (!disabled) {
      scale.value = withSpring(0.95, { damping: 15 });
    }
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15 });
  };

  const rarityColor = getRarityColor(card.rarity);
  const glowColor = getRarityGlow(card.rarity);
  const cardTypeColor = getCardTypeColor(card.cardType);
  const w = compact ? 70 : 100;
  const h = compact ? 105 : 150;

  if (faceDown || card.faceDown) {
    return (
      <AnimatedPressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        style={[animStyle, { width: w, height: h }]}
      >
        <View style={[styles.faceDownCard, { width: w, height: h, borderColor: '#4338ca' }]}>
          <Image source={cardImages.cardBack} style={styles.faceDownImage} resizeMode="cover" />
          <View style={styles.faceDownOverlay}>
            <Text style={styles.faceDownText}>?</Text>
          </View>
        </View>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      style={[animStyle, { width: w, height: h }]}
    >
      <View style={[styles.cardContainer, { width: w, height: h, borderColor: rarityColor }]}>
        <Animated.View
          style={[
            styles.glowBorder,
            glowStyle,
            {
              borderColor: glowColor,
              shadowColor: glowColor,
            },
          ]}
        />

        <Image
          source={cardImages[card.imageKey]}
          style={[styles.cardImage, { height: compact ? 40 : 60 }]}
          resizeMode="cover"
        />

        <View style={[styles.typeTag, { backgroundColor: cardTypeColor }]}>
          <Text style={styles.typeTagText}>
            {card.cardType === 'canavar' ? (card.mode === 'savunma' ? 'SAV' : 'SAL') : card.cardType.toUpperCase()}
          </Text>
        </View>

        <View style={styles.cardContent}>
          <Text style={[styles.cardName, compact && styles.cardNameCompact]} numberOfLines={1}>
            {card.name}
          </Text>

          {!compact && (
            <Text style={styles.cardDesc} numberOfLines={2}>
              {card.description}
            </Text>
          )}

          {card.cardType === 'monster' && (
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Ionicons name="flash" size={compact ? 8 : 10} color="#f59e0b" />
                <Text style={[styles.statText, { color: '#f59e0b' }]}>{card.attack}</Text>
              </View>
              <View style={styles.statBox}>
                <Ionicons name="shield" size={compact ? 8 : 10} color="#3b82f6" />
                <Text style={[styles.statText, { color: '#3b82f6' }]}>{card.defense}</Text>
              </View>
            </View>
          )}
        </View>

        {card.rarity === 'legendary' && (
          <View style={[styles.legendaryShine, { borderColor: 'rgba(245, 158, 11, 0.4)' }]} />
        )}
      </View>
    </AnimatedPressable>
  );
}

export function EmptySlot({ onPress, disabled }: { onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.emptySlot,
        pressed && !disabled && styles.emptySlotPressed,
      ]}
    >
      <Ionicons name="add" size={20} color={Colors.borderLight} />
    </Pressable>
  );
}

export function DeckPile({ count, label }: { count: number; label?: string }) {
  return (
    <View style={styles.deckContainer}>
      <View style={[styles.deckCard, { top: -4, left: -2 }]} />
      <View style={[styles.deckCard, { top: -2, left: -1 }]} />
      <View style={styles.deckCardTop}>
        <Text style={styles.deckLabel}>{label || 'DECK'}</Text>
        <Text style={styles.deckCount}>{count}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: '#0f0a1e',
    overflow: 'hidden',
    position: 'relative' as const,
  },
  glowBorder: {
    position: 'absolute' as const,
    top: -2,
    left: -2,
    right: -2,
    bottom: -2,
    borderRadius: 10,
    borderWidth: 3,
    zIndex: 10,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    ...Platform.select({
      android: { elevation: 10 },
      default: {},
    }),
  },
  cardImage: {
    width: '100%',
  },
  typeTag: {
    position: 'absolute' as const,
    top: 4,
    left: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    zIndex: 5,
  },
  typeTagText: {
    color: '#fff',
    fontSize: 7,
    fontWeight: '700' as const,
    letterSpacing: 0.5,
  },
  cardContent: {
    flex: 1,
    paddingHorizontal: 4,
    paddingVertical: 2,
    justifyContent: 'space-between' as const,
  },
  cardName: {
    color: '#e2e8f0',
    fontSize: 9,
    fontFamily: 'Cinzel_700Bold',
    textAlign: 'center' as const,
  },
  cardNameCompact: {
    fontSize: 7,
  },
  cardDesc: {
    color: '#94a3b8',
    fontSize: 6,
    textAlign: 'center' as const,
    lineHeight: 8,
  },
  statsRow: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 2,
    paddingBottom: 2,
  },
  statBox: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 2,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  statText: {
    fontSize: 8,
    fontWeight: '700' as const,
  },
  legendaryShine: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderRadius: 8,
  },
  faceDownCard: {
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: '#1e1b4b',
    overflow: 'hidden',
  },
  faceDownImage: {
    width: '100%',
    height: '100%',
    opacity: 0.5,
  },
  faceDownOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  faceDownText: {
    color: '#818cf8',
    fontSize: 24,
    fontWeight: '700' as const,
  },
  emptySlot: {
    width: 70,
    height: 105,
    borderRadius: 8,
    borderWidth: 2,
    borderStyle: 'dashed' as const,
    borderColor: Colors.border,
    backgroundColor: 'rgba(15, 10, 30, 0.4)',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  emptySlotPressed: {
    borderColor: Colors.gold,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  deckContainer: {
    width: 60,
    height: 85,
    position: 'relative' as const,
  },
  deckCard: {
    position: 'absolute' as const,
    width: 60,
    height: 85,
    borderRadius: 6,
    backgroundColor: '#1e1b4b',
    borderWidth: 1,
    borderColor: '#4338ca',
  },
  deckCardTop: {
    width: 60,
    height: 85,
    borderRadius: 6,
    backgroundColor: '#312e81',
    borderWidth: 2,
    borderColor: '#6366f1',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    zIndex: 5,
  },
  deckLabel: {
    color: '#a5b4fc',
    fontSize: 8,
    fontFamily: 'Cinzel_700Bold',
    letterSpacing: 2,
  },
  deckCount: {
    color: '#c7d2fe',
    fontSize: 14,
    fontWeight: '700' as const,
    marginTop: 2,
  },
});
