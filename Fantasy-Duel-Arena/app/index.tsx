import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Audio } from 'expo-av';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ImageBackground,
  Platform,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  useSharedValue,
  FadeIn,
  runOnJS,
} from 'react-native-reanimated';
import GameCard, { EmptySlot, DeckPile } from '@/components/GameCard';
import FieldCardWrapper from '@/components/FieldCard';
import HPBar from '@/components/HPBar';
import BattleLog from '@/components/BattleLog';
import ModeModal from '@/components/ModeModal';
import {
  DamagePopup,
  AttackLine,
  ScreenFlash,
  ShatterEffect,
  SpellEffect,
} from '@/components/BattleEffects';
import {
  GameState,
  CardData,
  createInitialGameState,
  CardMode,
} from '@/lib/gameData';
import cardImages from '@/lib/cardImages';
import Colors from '@/constants/colors';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const WEB_TOP_INSET = Platform.OS === 'web' ? 67 : 0;
const WEB_BOTTOM_INSET = Platform.OS === 'web' ? 34 : 0;

type VisualEffect =
  | { type: 'damage'; id: string; x: number; y: number; value: number; dmgType: 'damage' | 'heal' | 'critical' | 'blocked' }
  | { type: 'attackLine'; id: string; fromX: number; fromY: number; toX: number; toY: number; color: string }
  | { type: 'screenFlash'; id: string; color: string }
  | { type: 'shatter'; id: string; x: number; y: number; color: string }
  | { type: 'spell'; id: string; x: number; y: number; spellType: 'heal' | 'bolt' | 'surge' };

type AttackAnimation = {
  attackerSide: 'player' | 'enemy';
  attackerIndex: number;
  targetIndex: number;
  phase: 'lunge' | 'impact' | 'resolve';
};

let effectId = 0;
function nextEffectId() {
  effectId++;
  return 'fx_' + effectId;
}

export default function GameScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? WEB_TOP_INSET : insets.top;
  const bottomInset = Platform.OS === 'web' ? WEB_BOTTOM_INSET : insets.bottom;

  const [game, setGame] = useState<GameState>(createInitialGameState());
  const [modeModalVisible, setModeModalVisible] = useState(false);
  const [pendingPlacement, setPendingPlacement] = useState<{
    handIndex: number;
    slotIndex: number;
  } | null>(null);
  const [showStartScreen, setShowStartScreen] = useState(true);
  const [effects, setEffects] = useState<VisualEffect[]>([]);
  const [attackAnim, setAttackAnim] = useState<AttackAnimation | null>(null);
  const [animatingBattle, setAnimatingBattle] = useState(false);
  const [destroyingSlots, setDestroyingSlots] = useState<{ side: 'player' | 'enemy'; index: number }[]>([]);

  const enemyTurnTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slotPositions = useRef<Record<string, { x: number; y: number; w: number; h: number }>>({});

  const screenShakeX = useSharedValue(0);
  const screenShakeY = useSharedValue(0);

  const screenShakeStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: screenShakeX.value },
      { translateY: screenShakeY.value },
    ],
  }));

  useEffect(() => {
    return () => {
      if (enemyTurnTimeout.current) clearTimeout(enemyTurnTimeout.current);
    };
  }, []);

  const haptic = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, []);

  const hapticHeavy = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
  }, []);

  const hapticMedium = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, []);

  const triggerScreenShake = useCallback((intensity: number = 1) => {
    const s = 6 * intensity;
    screenShakeX.value = withSequence(
      withTiming(-s, { duration: 30 }),
      withTiming(s, { duration: 30 }),
      withTiming(-s * 0.7, { duration: 30 }),
      withTiming(s * 0.7, { duration: 30 }),
      withTiming(-s * 0.4, { duration: 30 }),
      withTiming(0, { duration: 30 }),
    );
    screenShakeY.value = withSequence(
      withTiming(-s * 0.5, { duration: 30 }),
      withTiming(s * 0.5, { duration: 30 }),
      withTiming(0, { duration: 40 }),
    );
  }, []);

  const addEffect = useCallback((effect: VisualEffect) => {
    setEffects(prev => [...prev, effect]);
    playEffectSound(effect);
  }, []);

  const playEffectSound = async (effect: VisualEffect) => {
    try {
      let soundUri = '';
      if (effect.type === 'damage') {
        if (effect.dmgType === 'critical') soundUri = 'https://www.soundjay.com/buttons/sounds/button-37.mp3';
        else if (effect.dmgType === 'heal') soundUri = 'https://www.soundjay.com/magic/magic-chime-02.mp3';
        else soundUri = 'https://www.soundjay.com/buttons/sounds/button-10.mp3';
      }
      if (effect.type === 'shatter') soundUri = 'https://www.soundjay.com/misc/sounds/glass-shatter-1.mp3';
      if (effect.type === 'spell') {
        if (effect.spellType === 'bolt') soundUri = 'https://www.soundjay.com/nature/sounds/thunder-1.mp3';
        else if (effect.spellType === 'surge') soundUri = 'https://www.soundjay.com/magic/magic-chime-03.mp3';
        else soundUri = 'https://www.soundjay.com/magic/magic-chime-01.mp3';
      }
      if (effect.type === 'attackLine') soundUri = 'https://www.soundjay.com/mechanical/sounds/sword-schwing-1.mp3';
      
      if (soundUri) {
        const { sound } = await Audio.Sound.createAsync({ uri: soundUri }, { shouldPlay: true, volume: 0.6 });
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && status.didJustFinish) {
            sound.unloadAsync();
          }
        });
      }
    } catch (e) {
      console.log('Sound error', e);
    }
  };

  const removeEffect = useCallback((id: string) => {
    setEffects(prev => prev.filter(e => e.id !== id));
  }, []);

  const getSlotCenter = (side: 'player' | 'enemy', index: number) => {
    const key = `${side}_${index}`;
    const pos = slotPositions.current[key];
    if (pos) {
      return { x: pos.x + pos.w / 2, y: pos.y + pos.h / 2 };
    }
    const baseX = SCREEN_W / 2 - 2 * 74 + index * 74;
    const baseY = side === 'enemy' ? 160 : 340;
    return { x: baseX + 35, y: baseY + 52 };
  };

  const handleSlotLayout = useCallback((side: 'player' | 'enemy', index: number, x: number, y: number, w: number, h: number) => {
    slotPositions.current[`${side}_${index}`] = { x, y, w, h };
  }, []);

  const startNewGame = () => {
    setGame(createInitialGameState());
    setShowStartScreen(false);
    setEffects([]);
    setAttackAnim(null);
    setAnimatingBattle(false);
    setDestroyingSlots([]);
    hapticHeavy();
  };

  const drawCard = useCallback(() => {
    setGame(prev => {
      if (prev.currentPhase !== 'draw') return prev;
      if (prev.playerDeck.length === 0) {
        return { ...prev, currentPhase: 'main', message: 'No cards left to draw! Place or battle.' };
      }
      const newDeck = [...prev.playerDeck];
      const drawnCard = newDeck.shift()!;
      return {
        ...prev,
        playerHand: [...prev.playerHand, drawnCard],
        playerDeck: newDeck,
        currentPhase: 'main',
        message: `Drew ${drawnCard.name}! Place cards or enter battle.`,
      };
    });
    haptic();
  }, []);

  const selectHandCard = useCallback((index: number) => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'main') return prev;
      const card = prev.playerHand[index];
      if (!card) return prev;
      if (card.cardType === 'spell') {
        return handleSpellCard(prev, index);
      }
      return {
        ...prev,
        selectedHandCard: prev.selectedHandCard === index ? null : index,
        selectedFieldCard: null,
        message: `Selected ${card.name}. Tap an empty field slot to place it.`,
      };
    });
    haptic();
  }, [animatingBattle]);

  const handleSpellCard = (state: GameState, handIndex: number): GameState => {
    const card = state.playerHand[handIndex];
    const newHand = [...state.playerHand];
    newHand.splice(handIndex, 1);

    if (card.name === 'Healing Light') {
      const spellPos = getSlotCenter('player', 2);
      addEffect({ type: 'spell', id: nextEffectId(), x: spellPos.x, y: spellPos.y, spellType: 'heal' });
      addEffect({ type: 'damage', id: nextEffectId(), x: spellPos.x, y: spellPos.y - 30, value: 800, dmgType: 'heal' });
      hapticMedium();
      return {
        ...state,
        playerHand: newHand,
        playerHP: Math.min(4000, state.playerHP + 800),
        message: 'Healing Light restored 800 HP!',
        selectedHandCard: null,
      };
    }
    if (card.name === 'Dark Bolt') {
      const targetPos = getSlotCenter('enemy', 2);
      addEffect({ type: 'spell', id: nextEffectId(), x: targetPos.x, y: targetPos.y, spellType: 'bolt' });
      addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#8b5cf6' });
      addEffect({ type: 'damage', id: nextEffectId(), x: targetPos.x, y: targetPos.y - 20, value: 500, dmgType: 'damage' });
      triggerScreenShake(0.8);
      hapticHeavy();
      const newEnemyHP = Math.max(0, state.enemyHP - 500);
      return {
        ...state,
        playerHand: newHand,
        enemyHP: newEnemyHP,
        damageFlash: 'enemy',
        message: 'Dark Bolt dealt 500 damage!',
        selectedHandCard: null,
        winner: newEnemyHP <= 0 ? 'player' : null,
        currentPhase: newEnemyHP <= 0 ? 'gameOver' : state.currentPhase,
      };
    }
    if (card.name === 'Power Surge') {
      const hasMonster = state.playerField.some(s => s.card && s.card.cardType === 'monster');
      if (!hasMonster) {
        return { ...state, message: 'No monster to boost! Place a monster first.' };
      }
      addEffect({ type: 'spell', id: nextEffectId(), x: SCREEN_W / 2, y: SCREEN_H / 2, spellType: 'surge' });
      addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#f59e0b' });
      hapticMedium();
      const newField = state.playerField.map(s => {
        if (s.card && s.card.cardType === 'monster') {
          return { card: { ...s.card, attack: s.card.attack + 500 } };
        }
        return s;
      });
      return {
        ...state,
        playerHand: newHand,
        playerField: newField,
        message: 'Power Surge! All monsters +500 ATK!',
        selectedHandCard: null,
      };
    }
    return state;
  };

  const placeCard = useCallback((slotIndex: number) => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'main') return prev;
      if (prev.selectedHandCard === null) return prev;
      if (prev.playerField[slotIndex].card !== null) return prev;

      const card = prev.playerHand[prev.selectedHandCard];
      if (!card) return prev;

      if (card.cardType === 'monster') {
        setPendingPlacement({ handIndex: prev.selectedHandCard, slotIndex });
        setModeModalVisible(true);
        return prev;
      }

      if (card.cardType === 'trap') {
        const newHand = [...prev.playerHand];
        newHand.splice(prev.selectedHandCard, 1);
        const newField = [...prev.playerField];
        newField[slotIndex] = { card: { ...card, faceDown: true } };
        return {
          ...prev,
          playerHand: newHand,
          playerField: newField,
          selectedHandCard: null,
          message: `Set ${card.name} face-down as a trap!`,
        };
      }
      return prev;
    });
    haptic();
  }, [animatingBattle]);

  const confirmPlacement = useCallback((mode: CardMode) => {
    if (!pendingPlacement) return;
    setModeModalVisible(false);

    setGame(prev => {
      const { handIndex, slotIndex } = pendingPlacement;
      const card = prev.playerHand[handIndex];
      if (!card) return prev;

      const newHand = [...prev.playerHand];
      newHand.splice(handIndex, 1);
      const newField = [...prev.playerField];
      newField[slotIndex] = { card: { ...card, mode, faceDown: false } };

      return {
        ...prev,
        playerHand: newHand,
        playerField: newField,
        selectedHandCard: null,
        message: `${card.name} summoned in ${mode} mode!`,
      };
    });

    setPendingPlacement(null);
    hapticHeavy();
  }, [pendingPlacement]);

  const selectFieldCard = useCallback((index: number) => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'battle' && prev.currentPhase !== 'main') return prev;
      const slot = prev.playerField[index];
      if (!slot.card) return prev;
      if (slot.card.cardType === 'trap') return prev;

      const isDeselecting = prev.selectedFieldCard === index;
      return {
        ...prev,
        selectedFieldCard: isDeselecting ? null : index,
        selectedHandCard: null,
        message: isDeselecting
          ? 'Card deselected.'
          : prev.currentPhase === 'battle'
          ? `${slot.card.name} ready! Now tap an enemy card to attack.`
          : `${slot.card.name} selected. Enter battle phase to attack.`,
      };
    });
    haptic();
  }, [animatingBattle]);

  const enterBattlePhase = useCallback(() => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'main') return prev;
      const hasAttacker = prev.playerField.some(s => s.card && s.card.cardType === 'monster');
      if (!hasAttacker) {
        return { ...prev, message: 'Place a monster first before entering battle!' };
      }
      return {
        ...prev,
        currentPhase: 'battle',
        message: 'Battle Phase! Select your monster, then target an enemy.',
      };
    });
    hapticHeavy();
  }, [animatingBattle]);

  const attackEnemyRef = useRef<(enemySlotIndex: number) => void>(() => {});

  attackEnemyRef.current = (enemySlotIndex: number) => {
    if (animatingBattle) return;

    const currentGame = game;
    if (currentGame.currentPhase !== 'battle') return;
    if (currentGame.selectedFieldCard === null) {
      setGame(prev => ({ ...prev, message: 'Select your card first!' }));
      return;
    }

    const atkSlot = currentGame.playerField[currentGame.selectedFieldCard];
    if (!atkSlot.card) return;

    setAnimatingBattle(true);
    const atkIdx = currentGame.selectedFieldCard;
    const defSlot = currentGame.enemyField[enemySlotIndex];
    const atkCardCopy = { ...atkSlot.card };
    const defCardCopy = defSlot.card ? { ...defSlot.card } : null;

    setAttackAnim({
      attackerSide: 'player',
      attackerIndex: atkIdx,
      targetIndex: enemySlotIndex,
      phase: 'lunge',
    });

    hapticMedium();

    setTimeout(() => {
      const atkPos = getSlotCenter('player', atkIdx);
      const defPos = getSlotCenter('enemy', enemySlotIndex);
      const lineColor = atkCardCopy.imageKey === 'dragon' ? '#f59e0b'
        : atkCardCopy.imageKey === 'assassin' ? '#8b5cf6'
        : '#10b981';

      addEffect({
        type: 'attackLine',
        id: nextEffectId(),
        fromX: atkPos.x,
        fromY: atkPos.y,
        toX: defPos.x,
        toY: defPos.y,
        color: lineColor,
      });

      setAttackAnim(prev => prev ? { ...prev, phase: 'impact' } : null);
      hapticHeavy();

      setTimeout(() => {
        triggerScreenShake(defCardCopy ? 1.2 : 0.8);
        resolveAttack(atkIdx, enemySlotIndex, atkCardCopy, defCardCopy);
      }, 350);
    }, 250);
  };

  const attackEnemy = useCallback((enemySlotIndex: number) => {
    attackEnemyRef.current(enemySlotIndex);
  }, []);

  const resolveAttack = (atkIdx: number, defIdx: number, atkCard: CardData, defCard: CardData | null) => {
    setGame(prev => {
      const newPlayerField = prev.playerField.map(s => ({ ...s }));
      const newEnemyField = prev.enemyField.map(s => ({ ...s }));
      let newPlayerHP = prev.playerHP;
      let newEnemyHP = prev.enemyHP;
      let msg = '';
      const destroyed: { side: 'player' | 'enemy'; index: number }[] = [];

      if (!defCard) {
        const dmg = atkCard.attack;
        newEnemyHP = Math.max(0, newEnemyHP - dmg);
        msg = `Direct attack! ${atkCard.name} deals ${dmg} damage!`;

        const defPos = getSlotCenter('enemy', defIdx);
        addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
        addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y, value: dmg, dmgType: 'critical' });
      } else if (defCard.cardType === 'trap') {
        // ... (existing trap logic)
        const trapNames = ['Mirror Wall', 'Shadow Snare', 'Ancient Trap'];
        const isMirror = defCard.name.includes('Mirror') || (defCard.name.includes('Ancient') && Math.random() > 0.5);
        
        if (isMirror) {
          const newAtk = Math.floor(atkCard.attack / 2);
          newPlayerField[atkIdx] = { card: { ...atkCard, attack: newAtk } };
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'enemy', index: defIdx });
          msg = `Trap! ${defCard.name} activated! ${atkCard.name}'s ATK reduced!`;

          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#06b6d4' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#06b6d4' });
        } else {
          newPlayerField[atkIdx] = { card: null };
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'player', index: atkIdx });
          destroyed.push({ side: 'enemy', index: defIdx });
          msg = `Trap! ${defCard.name} destroyed ${atkCard.name}!`;

          const atkPos = getSlotCenter('player', atkIdx);
          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#ef4444' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#8b5cf6' });
        }
      } else {
        const atkVal = atkCard.attack;
        const defVal = defCard.mode === 'defense' ? defCard.defense : defCard.attack;

        if (atkVal > defVal) {
          const dmg = defCard.mode === 'defense' ? 0 : atkVal - defVal;
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'enemy', index: defIdx });
          newEnemyHP = Math.max(0, newEnemyHP - dmg);

          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#ef4444' });
          if (dmg > 0) {
            addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y - 20, value: dmg, dmgType: 'damage' });
          }
          msg = `${atkCard.name} destroys ${defCard.name}!${dmg > 0 ? ` -${dmg} HP!` : ''}`;
        } else if (atkVal < defVal) {
          const dmg = defCard.mode === 'defense' ? 0 : defVal - atkVal;
          newPlayerField[atkIdx] = { card: null };
          destroyed.push({ side: 'player', index: atkIdx });
          newPlayerHP = Math.max(0, newPlayerHP - dmg);

          const atkPos = getSlotCenter('player', atkIdx);
          addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#3b82f6' });
          if (dmg > 0) {
            addEffect({ type: 'damage', id: nextEffectId(), x: atkPos.x, y: atkPos.y - 20, value: dmg, dmgType: 'damage' });
          }
          msg = `${defCard.name} counters! ${atkCard.name} destroyed!${dmg > 0 ? ` -${dmg} HP!` : ''}`;
        } else {
          newPlayerField[atkIdx] = { card: null };
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'player', index: atkIdx });
          destroyed.push({ side: 'enemy', index: defIdx });

          const atkPos = getSlotCenter('player', atkIdx);
          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#f59e0b' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#f59e0b' });
          msg = 'Clash! Both cards destroyed!';
        }
      }

      let winner = prev.winner;
      let phase: GameState['currentPhase'] = 'battle';
      if (newEnemyHP <= 0) {
        winner = 'player';
        phase = 'gameOver';
        msg += ' YOU WIN!';
      } else if (newPlayerHP <= 0) {
        winner = 'enemy';
        phase = 'gameOver';
        msg += ' YOU LOSE!';
      }

      setDestroyingSlots(destroyed);
      setTimeout(() => {
        setDestroyingSlots([]);
        setAttackAnim(null);
        setAnimatingBattle(false);
      }, 600);

      return {
        ...prev,
        playerField: newPlayerField,
        enemyField: newEnemyField,
        playerHP: newPlayerHP,
        enemyHP: newEnemyHP,
        selectedFieldCard: null,
        attackingCard: null,
        destroyedSlots: destroyed,
        damageFlash: newEnemyHP < prev.enemyHP ? 'enemy' : newPlayerHP < prev.playerHP ? 'player' : null,
        message: msg,
        winner,
        currentPhase: phase,
      };
    });
  };

  const endTurn = useCallback(() => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase === 'gameOver' || prev.currentPhase === 'enemyTurn') return prev;
      return {
        ...prev,
        currentPhase: 'enemyTurn',
        selectedFieldCard: null,
        selectedHandCard: null,
        destroyedSlots: [],
        damageFlash: null,
        message: 'Enemy turn...',
      };
    });
    haptic();

    enemyTurnTimeout.current = setTimeout(() => {
      performEnemyTurn();
    }, 1000);
  }, [animatingBattle]);

  const performEnemyTurn = () => {
    setAnimatingBattle(true);

    setGame(prev => {
      if (prev.winner) return prev;

      let state = { ...prev };
      state.enemyField = state.enemyField.map(s => ({ ...s }));
      state.playerField = state.playerField.map(s => ({ ...s }));
      state.enemyHand = [...state.enemyHand];
      state.enemyDeck = [...state.enemyDeck];

      if (state.enemyDeck.length > 0) {
        const drawn = state.enemyDeck.shift()!;
        state.enemyHand.push(drawn);
      }

      const emptySlots = state.enemyField
        .map((s, i) => (s.card === null ? i : -1))
        .filter(i => i >= 0);

      const monstersInHand = state.enemyHand.filter(c => c.cardType === 'monster');
      const spellsInHand = state.enemyHand.filter(c => c.cardType === 'spell');

      if (spellsInHand.length > 0 && Math.random() > 0.4) {
        const spell = spellsInHand[0];
        const spellIdx = state.enemyHand.indexOf(spell);
        state.enemyHand.splice(spellIdx, 1);

        if (spell.name === 'Healing Light') {
          state.enemyHP = Math.min(4000, state.enemyHP + 800);
          const pos = getSlotCenter('enemy', 2);
          addEffect({ type: 'spell', id: nextEffectId(), x: pos.x, y: pos.y, spellType: 'heal' });
          addEffect({ type: 'damage', id: nextEffectId(), x: pos.x, y: pos.y - 20, value: 800, dmgType: 'heal' });
          state.message = 'Enemy used Healing Light! +800 HP!';
        } else if (spell.name === 'Dark Bolt') {
          state.playerHP = Math.max(0, state.playerHP - 500);
          state.damageFlash = 'player';
          const pos = getSlotCenter('player', 2);
          addEffect({ type: 'spell', id: nextEffectId(), x: pos.x, y: pos.y, spellType: 'bolt' });
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#8b5cf6' });
          addEffect({ type: 'damage', id: nextEffectId(), x: pos.x, y: pos.y - 20, value: 500, dmgType: 'damage' });
          triggerScreenShake(0.8);
          state.message = 'Enemy used Dark Bolt! -500 HP!';
        } else if (spell.name === 'Power Surge') {
          state.enemyField = state.enemyField.map(s => {
            if (s.card && s.card.cardType === 'monster') {
              return { card: { ...s.card, attack: s.card.attack + 500 } };
            }
            return s;
          });
          addEffect({ type: 'spell', id: nextEffectId(), x: SCREEN_W / 2, y: SCREEN_H * 0.3, spellType: 'surge' });
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#f59e0b' });
          state.message = 'Enemy used Power Surge! All monsters +500 ATK!';
        }
      }

      if (monstersInHand.length > 0 && emptySlots.length > 0) {
        const strongest = monstersInHand.sort((a, b) => b.attack - a.attack)[0];
        const handIdx = state.enemyHand.indexOf(strongest);
        state.enemyHand.splice(handIdx, 1);
        const slot = emptySlots[0];
        const mode: CardMode = strongest.attack >= strongest.defense ? 'attack' : 'defense';
        state.enemyField[slot] = { card: { ...strongest, mode, faceDown: false } };
        state.message = `Enemy summoned ${strongest.name} in ${mode} mode!`;
      }

      const trapsInHand = state.enemyHand.filter(c => c.cardType === 'trap');
      const emptySlots2 = state.enemyField.map((s, i) => (s.card === null ? i : -1)).filter(i => i >= 0);
      if (trapsInHand.length > 0 && emptySlots2.length > 0) {
        const trap = trapsInHand[0];
        const trapIdx = state.enemyHand.indexOf(trap);
        state.enemyHand.splice(trapIdx, 1);
        state.enemyField[emptySlots2[0]] = { card: { ...trap, faceDown: true } };
      }

      return state;
    });

    setTimeout(() => {
      performEnemyAttack();
    }, 800);
  };

  const performEnemyAttack = () => {
    setGame(prev => {
      if (prev.winner) {
        setAnimatingBattle(false);
        return prev;
      }

      const enemyMonsters = prev.enemyField
        .map((s, i) => ({ slot: s, index: i }))
        .filter(x => x.slot.card && x.slot.card.cardType === 'monster' && x.slot.card.mode === 'attack');

      if (enemyMonsters.length === 0) {
        setTimeout(() => {
          setAnimatingBattle(false);
          setGame(p => ({
            ...p,
            currentPhase: 'draw',
            turn: p.turn + 1,
            message: 'Your turn! Draw a card.',
          }));
        }, 300);
        return prev;
      }

      const attacker = enemyMonsters.sort((a, b) => b.slot.card!.attack - a.slot.card!.attack)[0];
      const atkCard = { ...attacker.slot.card! };
      const attackerIdx = attacker.index;

      const playerCards = prev.playerField
        .map((s, i) => ({ slot: s, index: i }))
        .filter(x => x.slot.card !== null);

      let targetIdx = playerCards.length > 0 ? playerCards[0].index : 2;
      let targetCard: CardData | null = null;

      if (playerCards.length > 0) {
        const weakest = [...playerCards].sort((a, b) => {
          const aVal = a.slot.card!.mode === 'defense' ? a.slot.card!.defense : a.slot.card!.attack;
          const bVal = b.slot.card!.mode === 'defense' ? b.slot.card!.defense : b.slot.card!.attack;
          return aVal - bVal;
        })[0];
        targetIdx = weakest.index;
        targetCard = weakest.slot.card ? { ...weakest.slot.card } : null;
      }

      setAttackAnim({
        attackerSide: 'enemy',
        attackerIndex: attackerIdx,
        targetIndex: targetIdx,
        phase: 'lunge',
      });

      setTimeout(() => {
        const atkPos = getSlotCenter('enemy', attackerIdx);
        const defPos = getSlotCenter('player', targetIdx);

        addEffect({
          type: 'attackLine', id: nextEffectId(),
          fromX: atkPos.x, fromY: atkPos.y,
          toX: defPos.x, toY: defPos.y,
          color: atkCard.imageKey === 'dragon' ? '#f59e0b' : '#8b5cf6',
        });

        setAttackAnim(p => p ? { ...p, phase: 'impact' } : null);

        setTimeout(() => {
          setGame(state => {
            const newState = { ...state };
            newState.enemyField = newState.enemyField.map(s => ({ ...s }));
            newState.playerField = newState.playerField.map(s => ({ ...s }));
            const destroyed: { side: 'player' | 'enemy'; index: number }[] = [];

            if (!targetCard) {
              newState.playerHP = Math.max(0, newState.playerHP - atkCard.attack);
              newState.damageFlash = 'player';
              newState.message = `${atkCard.name} attacks directly! -${atkCard.attack} HP!`;
              addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
              addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y, value: atkCard.attack, dmgType: 'critical' });
              triggerScreenShake(1.5);
              hapticHeavy();
            } else if (targetCard.cardType === 'trap') {
              if (targetCard.name === 'Mirror Wall') {
                const newAtk = Math.floor(atkCard.attack / 2);
                newState.enemyField[attackerIdx] = { card: { ...atkCard, attack: newAtk } };
                newState.playerField[targetIdx] = { card: null };
                destroyed.push({ side: 'player', index: targetIdx });
                addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#06b6d4' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#06b6d4' });
                newState.message = `Trap! Mirror Wall halved ${atkCard.name}'s ATK to ${newAtk}!`;
              } else if (targetCard.name === 'Shadow Snare') {
                newState.enemyField[attackerIdx] = { card: null };
                newState.playerField[targetIdx] = { card: null };
                destroyed.push({ side: 'enemy', index: attackerIdx });
                destroyed.push({ side: 'player', index: targetIdx });
                addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#ef4444' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#8b5cf6' });
                newState.message = `Trap! Shadow Snare destroyed ${atkCard.name}!`;
              }
              triggerScreenShake(1);
              hapticHeavy();
            } else {
              const defVal = targetCard.mode === 'defense' ? targetCard.defense : targetCard.attack;
              if (atkCard.attack > defVal) {
                const dmg = targetCard.mode === 'defense' ? 0 : atkCard.attack - defVal;
                newState.playerField[targetIdx] = { card: null };
                destroyed.push({ side: 'player', index: targetIdx });
                newState.playerHP = Math.max(0, newState.playerHP - dmg);
                if (dmg > 0) newState.damageFlash = 'player';
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#ef4444' });
                if (dmg > 0) {
                  addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y - 20, value: dmg, dmgType: 'damage' });
                }
                newState.message = `${atkCard.name} destroys ${targetCard.name}!${dmg > 0 ? ` -${dmg} HP!` : ''}`;
                triggerScreenShake(1);
                hapticHeavy();
              } else if (atkCard.attack < defVal) {
                const dmg = targetCard.mode === 'defense' ? 0 : defVal - atkCard.attack;
                newState.enemyField[attackerIdx] = { card: null };
                destroyed.push({ side: 'enemy', index: attackerIdx });
                newState.enemyHP = Math.max(0, newState.enemyHP - dmg);
                addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#3b82f6' });
                newState.message = `${targetCard.name} counters! ${atkCard.name} destroyed!`;
                triggerScreenShake(0.8);
                hapticMedium();
              } else {
                newState.playerField[targetIdx] = { card: null };
                newState.enemyField[attackerIdx] = { card: null };
                destroyed.push({ side: 'player', index: targetIdx });
                destroyed.push({ side: 'enemy', index: attackerIdx });
                addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#f59e0b' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#f59e0b' });
                newState.message = 'Clash! Both cards destroyed!';
                triggerScreenShake(1.2);
                hapticHeavy();
              }
            }

            if (newState.playerHP <= 0) {
              newState.winner = 'enemy';
              newState.currentPhase = 'gameOver';
              newState.message += ' YOU LOSE!';
            } else if (newState.enemyHP <= 0) {
              newState.winner = 'player';
              newState.currentPhase = 'gameOver';
              newState.message += ' YOU WIN!';
            } else {
              newState.currentPhase = 'draw';
              newState.turn = newState.turn + 1;
              newState.message += ' Your turn! Draw a card.';
            }

            newState.destroyedSlots = destroyed;
            setDestroyingSlots(destroyed);

            setTimeout(() => {
              setDestroyingSlots([]);
              setAttackAnim(null);
              setAnimatingBattle(false);
            }, 600);

            return newState;
          });
        }, 350);
      }, 400);

      return prev;
    });
  };

  const isTargetable = (enemySlotIndex: number) => {
    return game.currentPhase === 'battle' && game.selectedFieldCard !== null && !animatingBattle;
  };

  const isCardAttacking = (side: 'player' | 'enemy', index: number) => {
    return attackAnim?.attackerSide === side && attackAnim?.attackerIndex === index;
  };

  const isCardBeingAttacked = (side: 'player' | 'enemy', index: number) => {
    if (!attackAnim) return false;
    const targetSide = attackAnim.attackerSide === 'player' ? 'enemy' : 'player';
    return side === targetSide && attackAnim.targetIndex === index && attackAnim.phase === 'impact';
  };

  const isDestroying = (side: 'player' | 'enemy', index: number) => {
    return destroyingSlots.some(d => d.side === side && d.index === index);
  };

  const pendingCard = pendingPlacement ? game.playerHand[pendingPlacement.handIndex] : null;

  if (showStartScreen) {
    return (
      <ImageBackground source={cardImages.background} style={styles.bg} resizeMode="cover">
        <View style={[styles.startOverlay, { paddingTop: topInset + 40, paddingBottom: bottomInset + 20 }]}>
          <Animated.View entering={FadeIn.duration(800)} style={styles.startContent}>
            <Text style={styles.startTitle}>DUEL ARENA</Text>
            <Text style={styles.startSubtitle}>Fantasy Card Battle</Text>
            <View style={styles.startDivider} />
            <Text style={styles.startDesc}>
              Draw cards, summon monsters, cast spells, and defeat your opponent in this epic card battle!
            </Text>
            <Pressable
              style={({ pressed }) => [styles.startBtn, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
              onPress={startNewGame}
            >
              <Ionicons name="flash" size={20} color="#000" />
              <Text style={styles.startBtnText}>START DUEL</Text>
            </Pressable>
          </Animated.View>
        </View>
      </ImageBackground>
    );
  }

  if (game.currentPhase === 'gameOver') {
    return (
      <ImageBackground source={cardImages.background} style={styles.bg} resizeMode="cover">
        <View style={[styles.startOverlay, { paddingTop: topInset + 40, paddingBottom: bottomInset + 20 }]}>
          <Animated.View entering={FadeIn.duration(600)} style={styles.startContent}>
            <Text style={[styles.startTitle, { color: game.winner === 'player' ? '#f59e0b' : '#ef4444' }]}>
              {game.winner === 'player' ? 'VICTORY!' : 'DEFEAT!'}
            </Text>
            <Text style={styles.startSubtitle}>
              {game.winner === 'player' ? 'You have won the duel!' : 'The enemy has defeated you.'}
            </Text>
            <View style={styles.gameOverStats}>
              <View style={styles.goStatRow}>
                <Text style={styles.goStatLabel}>Your HP</Text>
                <Text style={[styles.goStatValue, { color: '#10b981' }]}>{game.playerHP}</Text>
              </View>
              <View style={styles.goStatRow}>
                <Text style={styles.goStatLabel}>Enemy HP</Text>
                <Text style={[styles.goStatValue, { color: '#ef4444' }]}>{game.enemyHP}</Text>
              </View>
              <View style={styles.goStatRow}>
                <Text style={styles.goStatLabel}>Turns</Text>
                <Text style={styles.goStatValue}>{game.turn}</Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [styles.startBtn, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
              onPress={startNewGame}
            >
              <Ionicons name="refresh" size={20} color="#000" />
              <Text style={styles.startBtnText}>NEW DUEL</Text>
            </Pressable>
          </Animated.View>
        </View>
      </ImageBackground>
    );
  }

  return (
    <ImageBackground source={cardImages.background} style={styles.bg} resizeMode="cover">
      <Animated.View style={[styles.overlay, { paddingTop: topInset + 4, paddingBottom: bottomInset + 4 }, screenShakeStyle]}>
        <View style={styles.topBar}>
          <HPBar
            hp={game.enemyHP}
            maxHP={4000}
            name="Dragon Lord"
            isEnemy
            flash={game.damageFlash === 'enemy'}
          />
          <View style={styles.turnBadge}>
            <Text style={styles.turnText}>T{game.turn}</Text>
          </View>
          <DeckPile count={game.enemyDeck.length} label="DECK" />
        </View>

        <View style={styles.fieldArea}>
          <View style={styles.fieldRow}>
            {game.enemyField.map((slot, i) => (
              <FieldCardWrapper
                key={`ef-${i}`}
                card={slot.card}
                index={i}
                isEnemy
                selected={false}
                targetable={isTargetable(i)}
                attacking={isCardAttacking('enemy', i)}
                beingAttacked={isCardBeingAttacked('enemy', i)}
                destroying={isDestroying('enemy', i)}
                onPress={() => attackEnemy(i)}
                disabled={animatingBattle}
                onLayout={(idx, x, y, w, h) => handleSlotLayout('enemy', idx, x, y, w, h)}
              />
            ))}
          </View>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <BattleLog message={game.message} phase={game.currentPhase} />
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.fieldRow}>
            {game.playerField.map((slot, i) => (
              <FieldCardWrapper
                key={`pf-${i}`}
                card={slot.card}
                index={i}
                isEnemy={false}
                selected={game.selectedFieldCard === i}
                targetable={false}
                attacking={isCardAttacking('player', i)}
                beingAttacked={isCardBeingAttacked('player', i)}
                destroying={isDestroying('player', i)}
                onPress={() => {
                  if (slot.card) {
                    selectFieldCard(i);
                  } else if (game.selectedHandCard !== null && game.currentPhase === 'main') {
                    placeCard(i);
                  }
                }}
                disabled={animatingBattle}
                onLayout={(idx, x, y, w, h) => handleSlotLayout('player', idx, x, y, w, h)}
              />
            ))}
          </View>
        </View>

        <View style={styles.actionBar}>
          {game.currentPhase === 'draw' && (
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.drawBtn, pressed && styles.actionBtnPressed]}
              onPress={drawCard}
            >
              <MaterialCommunityIcons name="cards-outline" size={16} color="#06b6d4" />
              <Text style={[styles.actionBtnText, { color: '#06b6d4' }]}>Draw</Text>
            </Pressable>
          )}
          {game.currentPhase === 'main' && (
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.battleBtn, pressed && styles.actionBtnPressed]}
              onPress={enterBattlePhase}
            >
              <Ionicons name="flash" size={16} color="#ef4444" />
              <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>Battle</Text>
            </Pressable>
          )}
          {game.currentPhase === 'battle' && game.selectedFieldCard !== null && (
            <View style={styles.targetHint}>
              <Ionicons name="arrow-up" size={14} color="#ef4444" />
              <Text style={styles.targetHintText}>Tap enemy card to attack</Text>
            </View>
          )}
          {(game.currentPhase === 'main' || game.currentPhase === 'battle') && (
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.endBtn, pressed && styles.actionBtnPressed]}
              onPress={endTurn}
              disabled={animatingBattle}
            >
              <Ionicons name="arrow-forward" size={16} color="#f59e0b" />
              <Text style={[styles.actionBtnText, { color: '#f59e0b' }]}>End Turn</Text>
            </Pressable>
          )}
          {game.currentPhase === 'enemyTurn' && (
            <View style={styles.enemyTurnIndicator}>
              <MaterialCommunityIcons name="sword-cross" size={16} color="#ef4444" />
              <Text style={styles.enemyTurnText}>Enemy is playing...</Text>
            </View>
          )}
        </View>

        <View style={styles.bottomBar}>
          <DeckPile count={game.playerDeck.length} />
          <View style={styles.playerHPRow}>
            <HPBar hp={game.playerHP} maxHP={4000} name="You" flash={game.damageFlash === 'player'} />
          </View>
          <View style={styles.handCount}>
            <Ionicons name="hand-left-outline" size={14} color="#94a3b8" />
            <Text style={styles.handCountText}>{game.playerHand.length}</Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.handContainer}
          style={styles.handScroll}
        >
          {game.playerHand.map((card, i) => (
            <View key={card.id} style={[styles.handCardWrapper, i > 0 && { marginLeft: -15 }]}>
              <GameCard
                card={card}
                compact
                selected={game.selectedHandCard === i}
                onPress={() => selectHandCard(i)}
                disabled={game.currentPhase !== 'main' || animatingBattle}
              />
            </View>
          ))}
        </ScrollView>

        {effects.map(fx => {
          if (fx.type === 'damage') {
            return (
              <DamagePopup
                key={fx.id}
                damage={fx.value}
                x={fx.x}
                y={fx.y}
                type={fx.dmgType}
                onComplete={() => removeEffect(fx.id)}
              />
            );
          }
          if (fx.type === 'attackLine') {
            return (
              <AttackLine
                key={fx.id}
                fromX={fx.fromX}
                fromY={fx.fromY}
                toX={fx.toX}
                toY={fx.toY}
                color={fx.color}
                onComplete={() => removeEffect(fx.id)}
              />
            );
          }
          if (fx.type === 'screenFlash') {
            return (
              <ScreenFlash
                key={fx.id}
                color={fx.color}
                onComplete={() => removeEffect(fx.id)}
              />
            );
          }
          if (fx.type === 'shatter') {
            return (
              <ShatterEffect
                key={fx.id}
                x={fx.x}
                y={fx.y}
                color={fx.color}
                onComplete={() => removeEffect(fx.id)}
              />
            );
          }
          if (fx.type === 'spell') {
            return (
              <SpellEffect
                key={fx.id}
                type={fx.spellType}
                x={fx.x}
                y={fx.y}
                onComplete={() => removeEffect(fx.id)}
              />
            );
          }
          return null;
        })}
      </Animated.View>

      <ModeModal
        visible={modeModalVisible}
        card={pendingCard}
        onSelect={confirmPlacement}
        onCancel={() => {
          setModeModalVisible(false);
          setPendingPlacement(null);
        }}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bg: {
    flex: 1,
    backgroundColor: '#0a0612',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    paddingHorizontal: 8,
  },
  startOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    paddingHorizontal: 24,
  },
  startContent: {
    alignItems: 'center' as const,
    gap: 12,
  },
  startTitle: {
    color: '#f59e0b',
    fontSize: 36,
    fontFamily: 'Cinzel_700Bold',
    textShadowColor: 'rgba(245, 158, 11, 0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  startSubtitle: {
    color: '#94a3b8',
    fontSize: 14,
    fontFamily: 'Cinzel_400Regular',
  },
  startDivider: {
    width: 120,
    height: 1,
    backgroundColor: 'rgba(245, 158, 11, 0.3)',
    marginVertical: 8,
  },
  startDesc: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center' as const,
    lineHeight: 18,
    maxWidth: 280,
  },
  startBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    backgroundColor: '#f59e0b',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 12,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 15,
  },
  startBtnText: {
    color: '#000',
    fontSize: 16,
    fontFamily: 'Cinzel_700Bold',
    letterSpacing: 2,
  },
  topBar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  turnBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  turnText: {
    color: '#f59e0b',
    fontSize: 10,
    fontWeight: '700' as const,
  },
  fieldArea: {
    flex: 1,
    justifyContent: 'center' as const,
    gap: 6,
  },
  fieldRow: {
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    gap: 4,
  },
  dividerRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingVertical: 4,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
  },
  actionBar: {
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingVertical: 4,
    minHeight: 36,
  },
  actionBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  actionBtnPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.95 }],
  },
  drawBtn: {
    backgroundColor: 'rgba(6, 182, 212, 0.15)',
    borderColor: 'rgba(6, 182, 212, 0.5)',
  },
  battleBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: 'rgba(239, 68, 68, 0.5)',
  },
  endBtn: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  actionBtnText: {
    fontSize: 11,
    fontFamily: 'Cinzel_700Bold',
  },
  targetHint: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  targetHintText: {
    color: '#ef4444',
    fontSize: 9,
    fontFamily: 'Cinzel_400Regular',
  },
  enemyTurnIndicator: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  enemyTurnText: {
    color: '#ef4444',
    fontSize: 10,
    fontFamily: 'Cinzel_400Regular',
  },
  bottomBar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 4,
    marginTop: 2,
  },
  playerHPRow: {
    flex: 1,
  },
  handCount: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  handCountText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700' as const,
  },
  handScroll: {
    maxHeight: 115,
    flexGrow: 0,
  },
  handContainer: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 6,
    alignItems: 'flex-end' as const,
  },
  handCardWrapper: {
    zIndex: 1,
  },
  gameOverStats: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 16,
    gap: 8,
    width: 200,
    marginTop: 8,
  },
  goStatRow: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
  },
  goStatLabel: {
    color: '#94a3b8',
    fontSize: 12,
  },
  goStatValue: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '700' as const,
  },
});
