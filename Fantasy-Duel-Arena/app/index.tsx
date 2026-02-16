import { useRouter } from 'expo-router';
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
  SafeAreaView,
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
  const router = useRouter();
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
      if (prev.currentPhase !== 'cekme') return prev;
      if (prev.playerDeck.length === 0) {
        return { ...prev, currentPhase: 'ana', message: 'Çekilecek kart kalmadı! Kart oyna veya savaş.' };
      }
      const newDeck = [...prev.playerDeck];
      const drawnCard = newDeck.shift()!;
      return {
        ...prev,
        playerHand: [...prev.playerHand, drawnCard],
        playerDeck: newDeck,
        currentPhase: 'ana',
        message: `${drawnCard.name} çekildi! Kartlarını yerleştir veya savaşa gir.`,
      };
    });
    haptic();
  }, []);

  const selectHandCard = useCallback((index: number) => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'ana') return prev;
      const card = prev.playerHand[index];
      if (!card) return prev;
      if (card.cardType === 'buyu') {
        return handleSpellCard(prev, index);
      }
      return {
        ...prev,
        selectedHandCard: prev.selectedHandCard === index ? null : index,
        selectedFieldCard: null,
        message: `${card.name} seçildi. Yerleştirmek için boş bir alana dokun.`,
      };
    });
    haptic();
  }, [animatingBattle]);

  const handleSpellCard = (state: GameState, handIndex: number): GameState => {
    const card = state.playerHand[handIndex];
    const newHand = [...state.playerHand];
    newHand.splice(handIndex, 1);

    if (card.name === 'İyileştirici Işık') {
      const spellPos = getSlotCenter('player', 2);
      addEffect({ type: 'spell', id: nextEffectId(), x: spellPos.x, y: spellPos.y, spellType: 'heal' });
      addEffect({ type: 'damage', id: nextEffectId(), x: spellPos.x, y: spellPos.y - 30, value: 800, dmgType: 'heal' });
      hapticMedium();
      return {
        ...state,
        playerHand: newHand,
        playerHP: Math.min(4000, state.playerHP + 800),
        message: 'İyileştirici Işık 800 yaşam puanı yeniledi!',
        selectedHandCard: null,
      };
    }
    if (card.name === 'Karanlık Yıldırım') {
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
        message: 'Karanlık Yıldırım 500 hasar verdi!',
        selectedHandCard: null,
        winner: newEnemyHP <= 0 ? 'oyuncu' : null,
        currentPhase: newEnemyHP <= 0 ? 'oyunBitti' : state.currentPhase,
      };
    }
    if (card.name === 'Güç Patlaması') {
      const hasMonster = state.playerField.some(s => s.card && s.card.cardType === 'canavar');
      if (!hasMonster) {
        return { ...state, message: 'Güçlendirecek canavar yok! Önce bir canavar yerleştir.' };
      }
      addEffect({ type: 'spell', id: nextEffectId(), x: SCREEN_W / 2, y: SCREEN_H / 2, spellType: 'surge' });
      addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#f59e0b' });
      hapticMedium();
      const newField = state.playerField.map(s => {
        if (s.card && s.card.cardType === 'canavar') {
          return { card: { ...s.card, attack: s.card.attack + 500 } };
        }
        return s;
      });
      return {
        ...state,
        playerHand: newHand,
        playerField: newField,
        message: 'Güç Patlaması! Tüm canavarlar +500 saldırı gücü kazandı!',
        selectedHandCard: null,
      };
    }
    return state;
  };

  const placeCard = useCallback((slotIndex: number) => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'ana') return prev;
      if (prev.selectedHandCard === null) return prev;
      if (prev.playerField[slotIndex].card !== null) return prev;

      const card = prev.playerHand[prev.selectedHandCard];
      if (!card) return prev;

      if (card.cardType === 'canavar') {
        setPendingPlacement({ handIndex: prev.selectedHandCard, slotIndex });
        setModeModalVisible(true);
        return prev;
      }

      if (card.cardType === 'tuzak') {
        const newHand = [...prev.playerHand];
        newHand.splice(prev.selectedHandCard, 1);
        const newField = [...prev.playerField];
        newField[slotIndex] = { card: { ...card, faceDown: true } };
        return {
          ...prev,
          playerHand: newHand,
          playerField: newField,
          selectedHandCard: null,
          message: `${card.name} tuzak olarak kapalı yerleştirildi!`,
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
        message: `${card.name} ${mode === 'saldiri' ? 'saldırı' : 'savunma'} modunda çağrıldı!`,
      };
    });

    setPendingPlacement(null);
    hapticHeavy();
  }, [pendingPlacement]);

  const selectFieldCard = useCallback((index: number) => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'savas' && prev.currentPhase !== 'ana') return prev;
      const slot = prev.playerField[index];
      if (!slot.card) return prev;
      if (slot.card.cardType === 'tuzak') return prev;

      const isDeselecting = prev.selectedFieldCard === index;
      return {
        ...prev,
        selectedFieldCard: isDeselecting ? null : index,
        selectedHandCard: null,
        message: isDeselecting
          ? 'Kart seçimi iptal edildi.'
          : prev.currentPhase === 'savas'
          ? `${slot.card.name} hazır! Saldırmak için bir düşman kartına dokun.`
          : `${slot.card.name} seçildi. Saldırmak için savaş fazına geç.`,
      };
    });
    haptic();
  }, [animatingBattle]);

  const enterBattlePhase = useCallback(() => {
    if (animatingBattle) return;
    setGame(prev => {
      if (prev.currentPhase !== 'ana') return prev;
      const hasAttacker = prev.playerField.some(s => s.card && s.card.cardType === 'canavar');
      if (!hasAttacker) {
        return { ...prev, message: 'Savaşa girmeden önce bir canavar yerleştir!' };
      }
      return {
        ...prev,
        currentPhase: 'savas',
        message: 'Savaş Fazı! Canavarını seç ve hedefini belirle.',
      };
    });
    hapticHeavy();
  }, [animatingBattle]);

  const attackEnemyRef = useRef<(enemySlotIndex: number) => void>(() => {});

  attackEnemyRef.current = (enemySlotIndex: number) => {
    if (animatingBattle) return;

    const currentGame = game;
    if (currentGame.currentPhase !== 'savas') return;
    if (currentGame.selectedFieldCard === null) {
      setGame(prev => ({ ...prev, message: 'Önce kartını seç!' }));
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
        msg = `Doğrudan saldırı! ${atkCard.name}, ${dmg} hasar verdi!`;

        const defPos = getSlotCenter('enemy', defIdx);
        addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
        addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y, value: dmg, dmgType: 'critical' });
      } else if (defCard.cardType === 'tuzak') {
        const isMirror = defCard.name.includes('Kadim') || defCard.name.includes('Tuzak');
        if (isMirror) {
          const newAtk = Math.floor(atkCard.attack / 2);
          newPlayerField[atkIdx] = { card: { ...atkCard, attack: newAtk } };
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'enemy', index: defIdx });
          msg = `Tuzak! ${defCard.name} aktifleşti! ${atkCard.name}'in SAL gücü düştü!`;

          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#06b6d4' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#06b6d4' });
        } else {
          newPlayerField[atkIdx] = { card: null };
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'player', index: atkIdx });
          destroyed.push({ side: 'enemy', index: defIdx });
          msg = `Tuzak! ${defCard.name}, ${atkCard.name}'i yok etti!`;

          const atkPos = getSlotCenter('player', atkIdx);
          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#ef4444' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#8b5cf6' });
        }
      } else {
        const atkVal = atkCard.attack;
        const defVal = defCard.mode === 'savunma' ? defCard.defense : defCard.attack;

        if (atkVal > defVal) {
          const dmg = defCard.mode === 'savunma' ? 0 : atkVal - defVal;
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'enemy', index: defIdx });
          newEnemyHP = Math.max(0, newEnemyHP - dmg);

          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#ef4444' });
          if (dmg > 0) {
            addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y - 20, value: dmg, dmgType: 'damage' });
          }
          msg = `${atkCard.name}, ${defCard.name}'i yok etti!${dmg > 0 ? ` -${dmg} YP!` : ''}`;
        } else if (atkVal < defVal) {
          const dmg = defCard.mode === 'savunma' ? 0 : defVal - atkVal;
          newPlayerField[atkIdx] = { card: null };
          destroyed.push({ side: 'player', index: atkIdx });
          newPlayerHP = Math.max(0, newPlayerHP - dmg);

          const atkPos = getSlotCenter('player', atkIdx);
          addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#3b82f6' });
          if (dmg > 0) {
            addEffect({ type: 'damage', id: nextEffectId(), x: atkPos.x, y: atkPos.y - 20, value: dmg, dmgType: 'damage' });
          }
          msg = `${defCard.name} karşı koydu! ${atkCard.name} yok edildi!${dmg > 0 ? ` -${dmg} YP!` : ''}`;
        } else {
          newPlayerField[atkIdx] = { card: null };
          newEnemyField[defIdx] = { card: null };
          destroyed.push({ side: 'player', index: atkIdx });
          destroyed.push({ side: 'enemy', index: defIdx });

          const atkPos = getSlotCenter('player', atkIdx);
          const defPos = getSlotCenter('enemy', defIdx);
          addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#f59e0b' });
          addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#f59e0b' });
          msg = 'Çarpışma! İki kart da yok edildi!';
        }
      }

      let winner = prev.winner;
      let phase: GameState['currentPhase'] = 'savas';
      if (newEnemyHP <= 0) {
        winner = 'oyuncu';
        phase = 'oyunBitti';
        msg += ' KAZANDIN!';
      } else if (newPlayerHP <= 0) {
        winner = 'dusman';
        phase = 'oyunBitti';
        msg += ' KAYBETTİN!';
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
      if (prev.currentPhase === 'oyunBitti' || prev.currentPhase === 'dusmanSirasi') return prev;
      return {
        ...prev,
        currentPhase: 'dusmanSirasi',
        selectedFieldCard: null,
        selectedHandCard: null,
        destroyedSlots: [],
        damageFlash: null,
        message: 'Düşman sırası...',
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

      const monstersInHand = state.enemyHand.filter(c => c.cardType === 'canavar');
      const spellsInHand = state.enemyHand.filter(c => c.cardType === 'buyu');

      if (spellsInHand.length > 0 && Math.random() > 0.4) {
        const spell = spellsInHand[0];
        const spellIdx = state.enemyHand.indexOf(spell);
        state.enemyHand.splice(spellIdx, 1);

        if (spell.name === 'İyileştirici Işık') {
          state.enemyHP = Math.min(4000, state.enemyHP + 800);
          const pos = getSlotCenter('enemy', 2);
          addEffect({ type: 'spell', id: nextEffectId(), x: pos.x, y: pos.y, spellType: 'heal' });
          addEffect({ type: 'damage', id: nextEffectId(), x: pos.x, y: pos.y - 20, value: 800, dmgType: 'heal' });
          state.message = 'Düşman İyileştirici Işık kullandı! +800 YP!';
        } else if (spell.name === 'Karanlık Yıldırım') {
          state.playerHP = Math.max(0, state.playerHP - 500);
          state.damageFlash = 'player';
          const pos = getSlotCenter('player', 2);
          addEffect({ type: 'spell', id: nextEffectId(), x: pos.x, y: pos.y, spellType: 'bolt' });
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#8b5cf6' });
          addEffect({ type: 'damage', id: nextEffectId(), x: pos.x, y: pos.y - 20, value: 500, dmgType: 'damage' });
          triggerScreenShake(0.8);
          state.message = 'Düşman Karanlık Yıldırım kullandı! -500 YP!';
        } else if (spell.name === 'Güç Patlaması') {
          state.enemyField = state.enemyField.map(s => {
            if (s.card && s.card.cardType === 'canavar') {
              return { card: { ...s.card, attack: s.card.attack + 500 } };
            }
            return s;
          });
          addEffect({ type: 'spell', id: nextEffectId(), x: SCREEN_W / 2, y: SCREEN_H * 0.3, spellType: 'surge' });
          addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#f59e0b' });
          state.message = 'Düşman Güç Patlaması kullandı! Tüm canavarlar +500 SAL!';
        }
      }

      if (monstersInHand.length > 0 && emptySlots.length > 0) {
        const strongest = monstersInHand.sort((a, b) => b.attack - a.attack)[0];
        const handIdx = state.enemyHand.indexOf(strongest);
        state.enemyHand.splice(handIdx, 1);
        const slot = emptySlots[0];
        const mode: CardMode = strongest.attack >= strongest.defense ? 'saldiri' : 'savunma';
        state.enemyField[slot] = { card: { ...strongest, mode, faceDown: false } };
        state.message = `Düşman ${strongest.name} çağırdı (${mode === 'saldiri' ? 'Saldırı' : 'Savunma'})!`;
      }

      const trapsInHand = state.enemyHand.filter(c => c.cardType === 'tuzak');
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
        .filter(x => x.slot.card && x.slot.card.cardType === 'canavar' && x.slot.card.mode === 'saldiri');

      if (enemyMonsters.length === 0) {
        setTimeout(() => {
          setAnimatingBattle(false);
          setGame(p => ({
            ...p,
            currentPhase: 'cekme',
            turn: p.turn + 1,
            message: 'Senin sıran! Bir kart çek.',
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
          const aVal = a.slot.card!.mode === 'savunma' ? a.slot.card!.defense : a.slot.card!.attack;
          const bVal = b.slot.card!.mode === 'savunma' ? b.slot.card!.defense : b.slot.card!.attack;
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
              newState.message = `${atkCard.name} doğrudan saldırdı! -${atkCard.attack} YP!`;
              addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
              addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y, value: atkCard.attack, dmgType: 'critical' });
              triggerScreenShake(1.5);
              hapticHeavy();
            } else if (targetCard.cardType === 'tuzak') {
              const isMirror = targetCard.name.includes('Kadim') || targetCard.name.includes('Tuzak');
              if (isMirror) {
                const newAtk = Math.floor(atkCard.attack / 2);
                newState.enemyField[attackerIdx] = { card: { ...atkCard, attack: newAtk } };
                newState.playerField[targetIdx] = { card: null };
                destroyed.push({ side: 'player', index: targetIdx });
                addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#06b6d4' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#06b6d4' });
                newState.message = `Tuzak! ${targetCard.name} ${atkCard.name}'in SAL gücünü ${newAtk}'e düşürdü!`;
              } else {
                newState.enemyField[attackerIdx] = { card: null };
                newState.playerField[targetIdx] = { card: null };
                destroyed.push({ side: 'enemy', index: attackerIdx });
                destroyed.push({ side: 'player', index: targetIdx });
                addEffect({ type: 'screenFlash', id: nextEffectId(), color: '#ef4444' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#ef4444' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#8b5cf6' });
                newState.message = `Tuzak! ${targetCard.name}, ${atkCard.name}'i yok etti!`;
              }
              triggerScreenShake(1);
              hapticHeavy();
            } else {
              const defVal = targetCard.mode === 'savunma' ? targetCard.defense : targetCard.attack;
              if (atkCard.attack > defVal) {
                const dmg = targetCard.mode === 'savunma' ? 0 : atkCard.attack - defVal;
                newState.playerField[targetIdx] = { card: null };
                destroyed.push({ side: 'player', index: targetIdx });
                newState.playerHP = Math.max(0, newState.playerHP - dmg);
                if (dmg > 0) newState.damageFlash = 'player';
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#ef4444' });
                if (dmg > 0) {
                  addEffect({ type: 'damage', id: nextEffectId(), x: defPos.x, y: defPos.y - 20, value: dmg, dmgType: 'damage' });
                }
                newState.message = `${atkCard.name}, ${targetCard.name}'i yok etti!${dmg > 0 ? ` -${dmg} YP!` : ''}`;
                triggerScreenShake(1);
                hapticHeavy();
              } else if (atkCard.attack < defVal) {
                const dmg = targetCard.mode === 'savunma' ? 0 : defVal - atkCard.attack;
                newState.enemyField[attackerIdx] = { card: null };
                destroyed.push({ side: 'enemy', index: attackerIdx });
                newState.enemyHP = Math.max(0, newState.enemyHP - dmg);
                addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#3b82f6' });
                newState.message = `${targetCard.name} karşı koydu! ${atkCard.name} yok edildi!`;
                triggerScreenShake(0.8);
                hapticMedium();
              } else {
                newState.playerField[targetIdx] = { card: null };
                newState.enemyField[attackerIdx] = { card: null };
                destroyed.push({ side: 'player', index: targetIdx });
                destroyed.push({ side: 'enemy', index: attackerIdx });
                addEffect({ type: 'shatter', id: nextEffectId(), x: atkPos.x, y: atkPos.y, color: '#f59e0b' });
                addEffect({ type: 'shatter', id: nextEffectId(), x: defPos.x, y: defPos.y, color: '#f59e0b' });
                newState.message = 'Çarpışma! İki kart da yok edildi!';
                triggerScreenShake(1.2);
                hapticHeavy();
              }
            }

            if (newState.playerHP <= 0) {
              newState.winner = 'dusman';
              newState.currentPhase = 'oyunBitti';
              newState.message += ' KAYBETTİN!';
            } else if (newState.enemyHP <= 0) {
              newState.winner = 'oyuncu';
              newState.currentPhase = 'oyunBitti';
              newState.message += ' KAZANDIN!';
            } else {
              newState.currentPhase = 'cekme';
              newState.turn = newState.turn + 1;
              newState.message += ' Senin sıran! Kart çek.';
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
            <Text style={styles.startTitle}>DUELLO ARENASI</Text>
            <Text style={styles.startSubtitle}>Fantastik Kart Savaşı</Text>
            <View style={styles.startDivider} />
            <Text style={styles.startDesc}>
              Kart çek, canavarlarını çağır, büyülerini yap ve bu destansı kart savaşında rakibini alt et!
            </Text>
            <Pressable
              style={({ pressed }) => [styles.startBtn, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
              onPress={startNewGame}
            >
              <Ionicons name="flash" size={20} color="#000" />
              <Text style={styles.startBtnText}>DÜELLOYA BAŞLA</Text>
            </Pressable>
          </Animated.View>
        </View>
      </ImageBackground>
    );
  }

  if (game.currentPhase === 'oyunBitti') {
    return (
      <ImageBackground source={cardImages.background} style={styles.bg} resizeMode="cover">
        <View style={[styles.startOverlay, { paddingTop: topInset + 40, paddingBottom: bottomInset + 20 }]}>
          <Animated.View entering={FadeIn.duration(600)} style={styles.startContent}>
            <Text style={[styles.startTitle, { color: game.winner === 'oyuncu' ? '#f59e0b' : '#ef4444' }]}>
              {game.winner === 'oyuncu' ? 'ZAFER!' : 'BOZGUN!'}
            </Text>
            <Text style={styles.startSubtitle}>
              {game.winner === 'oyuncu' ? 'Düelloyu kazandın!' : 'Düşman seni mağlup etti.'}
            </Text>
            <View style={styles.gameOverStats}>
              <View style={styles.goStatRow}>
                <Text style={styles.goStatLabel}>Senin YP</Text>
                <Text style={[styles.goStatValue, { color: '#10b981' }]}>{game.playerHP}</Text>
              </View>
              <View style={styles.goStatRow}>
                <Text style={styles.goStatLabel}>Düşman YP</Text>
                <Text style={[styles.goStatValue, { color: '#ef4444' }]}>{game.enemyHP}</Text>
              </View>
              <View style={styles.goStatRow}>
                <Text style={styles.goStatLabel}>Tur Sayısı</Text>
                <Text style={styles.goStatValue}>{game.turn}</Text>
              </View>
            </View>
            <Pressable
              style={({ pressed }) => [styles.startBtn, pressed && { opacity: 0.8, transform: [{ scale: 0.96 }] }]}
              onPress={startNewGame}
            >
              <Ionicons name="refresh" size={20} color="#000" />
              <Text style={styles.startBtnText}>YENİ DÜELLO</Text>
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
          <Pressable onPress={() => router.push('/collection')} style={styles.collectionBtn}>
            <Ionicons name="library" size={20} color={Colors.gold} />
            <Text style={styles.collectionText}>Koleksiyon</Text>
          </Pressable>
          <HPBar
            hp={game.enemyHP}
            maxHP={4000}
            name="Ejderha Lordu"
            isEnemy
            flash={game.damageFlash === 'enemy'}
          />
          <View style={styles.turnBadge}>
            <Text style={styles.turnText}>T{game.turn}</Text>
          </View>
          <DeckPile count={game.enemyDeck.length} label="DESTE" />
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
          {game.currentPhase === 'cekme' && (
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.drawBtn, pressed && styles.actionBtnPressed]}
              onPress={drawCard}
            >
              <MaterialCommunityIcons name="cards-outline" size={16} color="#06b6d4" />
              <Text style={[styles.actionBtnText, { color: '#06b6d4' }]}>Kart Çek</Text>
            </Pressable>
          )}
          {game.currentPhase === 'ana' && (
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.battleBtn, pressed && styles.actionBtnPressed]}
              onPress={enterBattlePhase}
            >
              <Ionicons name="flash" size={16} color="#ef4444" />
              <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>Savaş</Text>
            </Pressable>
          )}
          {game.currentPhase === 'savas' && game.selectedFieldCard !== null && (
            <View style={styles.targetHint}>
              <Ionicons name="arrow-up" size={14} color="#ef4444" />
              <Text style={styles.targetHintText}>Hedefe dokun!</Text>
            </View>
          )}
          {(game.currentPhase === 'ana' || game.currentPhase === 'savas') && (
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.endBtn, pressed && styles.actionBtnPressed]}
              onPress={endTurn}
              disabled={animatingBattle}
            >
              <Ionicons name="arrow-forward" size={16} color="#f59e0b" />
              <Text style={[styles.actionBtnText, { color: '#f59e0b' }]}>Sırayı Bitir</Text>
            </Pressable>
          )}
          {game.currentPhase === 'dusmanSirasi' && (
            <View style={styles.enemyTurnIndicator}>
              <MaterialCommunityIcons name="sword-cross" size={16} color="#ef4444" />
              <Text style={styles.enemyTurnText}>Düşman oynuyor...</Text>
            </View>
          )}
        </View>

        <View style={styles.bottomBar}>
          <DeckPile count={game.playerDeck.length} label="DESTE" />
          <View style={styles.playerHPRow}>
            <HPBar hp={game.playerHP} maxHP={4000} name="Sen" flash={game.damageFlash === 'player'} />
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
  collectionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    marginRight: 8,
  },
  collectionText: {
    color: Colors.gold,
    fontSize: 10,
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
