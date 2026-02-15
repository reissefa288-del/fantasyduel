export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'nature' | 'mythical';
export type CardType = 'monster' | 'spell' | 'trap';
export type CardMode = 'attack' | 'defense';

export interface CardData {
  id: string;
  name: string;
  description: string;
  attack: number;
  defense: number;
  imageKey: 'dragon' | 'assassin' | 'healer' | 'cardBack';
  rarity: Rarity;
  monsterType?: string;
  cardType: CardType;
  mode?: CardMode;
  faceDown?: boolean;
}

export interface FieldSlot {
  card: CardData | null;
}

export interface GameState {
  playerHP: number;
  enemyHP: number;
  playerHand: CardData[];
  enemyHand: CardData[];
  playerField: FieldSlot[];
  enemyField: FieldSlot[];
  playerDeck: CardData[];
  enemyDeck: CardData[];
  currentPhase: 'draw' | 'main' | 'battle' | 'end' | 'enemyTurn' | 'gameOver';
  selectedHandCard: number | null;
  selectedFieldCard: number | null;
  turn: number;
  message: string;
  winner: 'player' | 'enemy' | null;
  attackingCard: number | null;
  destroyedSlots: { side: 'player' | 'enemy'; index: number }[];
  damageFlash: 'player' | 'enemy' | null;
}

let cardIdCounter = 0;
function genId(): string {
  cardIdCounter++;
  return 'card_' + cardIdCounter + '_' + Date.now().toString(36);
}

const MONSTER_TEMPLATES: Omit<CardData, 'id'>[] = [
  // Generating 60 Monsters (Mix of Legendary, Epic, Mythical)
  ...Array.from({ length: 20 }).map((_, i) => ({
    name: `Legendary Beast ${i + 1}`,
    description: "A creature of myth, spoken of in ancient scrolls.",
    attack: 2500 + (i * 50),
    defense: 2000 + (i * 40),
    imageKey: 'dragon' as const,
    rarity: 'legendary' as const,
    monsterType: 'Dragon',
    cardType: 'monster' as const,
  })),
  ...Array.from({ length: 20 }).map((_, i) => ({
    name: `Epic Warrior ${i + 1}`,
    description: "A champion who has never known defeat.",
    attack: 1800 + (i * 30),
    defense: 1500 + (i * 20),
    imageKey: 'assassin' as const,
    rarity: 'epic' as const,
    monsterType: 'Warrior',
    cardType: 'monster' as const,
  })),
  ...Array.from({ length: 20 }).map((_, i) => ({
    name: `Mythical Spirit ${i + 1}`,
    description: "An ethereal being from the celestial planes.",
    attack: 2200 + (i * 45),
    defense: 1800 + (i * 35),
    imageKey: 'healer' as const,
    rarity: 'mythical' as const,
    monsterType: 'Spirit',
    cardType: 'monster' as const,
  }))
];

const TRAP_TEMPLATES: Omit<CardData, 'id'>[] = [
  ...Array.from({ length: 20 }).map((_, i) => ({
    name: `Ancient Trap ${i + 1}`,
    description: `A hidden danger that activates when ${i % 2 === 0 ? 'attacked' : 'the enemy summons'}.`,
    attack: 0,
    defense: 0,
    imageKey: 'assassin' as const,
    rarity: i % 3 === 0 ? 'legendary' : (i % 2 === 0 ? 'epic' : 'rare'),
    cardType: 'trap' as const,
    faceDown: true,
  }))
];

const SPELL_TEMPLATES: Omit<CardData, 'id'>[] = [
  {
    name: 'Healing Light',
    description: 'Restore 800 HP to your life points.',
    attack: 0,
    defense: 0,
    imageKey: 'healer',
    rarity: 'nature',
    cardType: 'spell',
  },
  {
    name: 'Dark Bolt',
    description: 'Deal 500 damage to enemy HP directly.',
    attack: 500,
    defense: 0,
    imageKey: 'assassin',
    rarity: 'epic',
    cardType: 'spell',
  },
  {
    name: 'Power Surge',
    description: 'Boost one monster ATK by 500 this turn.',
    attack: 0,
    defense: 0,
    imageKey: 'dragon',
    rarity: 'rare',
    cardType: 'spell',
  },
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function createDeck(): CardData[] {
  const deck: CardData[] = [];
  // 60 Monsters
  MONSTER_TEMPLATES.forEach(t => deck.push({ ...t, id: genId() }));
  // 20 Traps
  TRAP_TEMPLATES.forEach(t => deck.push({ ...t, id: genId(), faceDown: true }));
  // Standard spells
  for (let i = 0; i < 5; i++) {
    SPELL_TEMPLATES.forEach(t => deck.push({ ...t, id: genId() }));
  }
  return shuffle(deck);
}

export function createInitialGameState(): GameState {
  const playerDeck = createDeck();
  const enemyDeck = createDeck();

  const playerHand = playerDeck.splice(0, 5);
  const enemyHand = enemyDeck.splice(0, 5);

  return {
    playerHP: 4000,
    enemyHP: 4000,
    playerHand,
    enemyHand,
    playerField: Array(5).fill(null).map(() => ({ card: null })),
    enemyField: Array(5).fill(null).map(() => ({ card: null })),
    playerDeck,
    enemyDeck,
    currentPhase: 'draw',
    selectedHandCard: null,
    selectedFieldCard: null,
    turn: 1,
    message: 'Your turn! Draw a card.',
    winner: null,
    attackingCard: null,
    destroyedSlots: [],
    damageFlash: null,
  };
}

export function getRarityColor(rarity: Rarity): string {
  switch (rarity) {
    case 'legendary': return '#f59e0b'; // Gold
    case 'mythical': return '#ef4444'; // Red
    case 'epic': return '#8b5cf6'; // Purple
    case 'rare': return '#06b6d4';
    case 'nature': return '#10b981';
    case 'common':
    default: return '#94a3b8';
  }
}

export function getRarityGlow(rarity: Rarity): string {
  switch (rarity) {
    case 'legendary': return 'rgba(245, 158, 11, 0.8)';
    case 'mythical': return 'rgba(239, 68, 68, 0.8)';
    case 'epic': return 'rgba(139, 92, 246, 0.8)';
    case 'rare': return 'rgba(6, 182, 212, 0.6)';
    case 'nature': return 'rgba(16, 185, 129, 0.6)';
    case 'common':
    default: return 'rgba(148, 163, 184, 0.3)';
  }
}

export function getCardTypeColor(cardType: CardType): string {
  switch (cardType) {
    case 'monster': return '#f59e0b';
    case 'spell': return '#06b6d4';
    case 'trap': return '#ef4444';
    default: return '#94a3b8';
  }
}
