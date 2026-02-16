export type Rarity = 'klasik' | 'destansi' | 'epik' | 'mistik';
export type CardType = 'canavar' | 'buyu' | 'tuzak';
export type CardMode = 'saldiri' | 'savunma';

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
  currentPhase: 'cekme' | 'ana' | 'savas' | 'son' | 'dusmanSirasi' | 'oyunBitti';
  selectedHandCard: number | null;
  selectedFieldCard: number | null;
  turn: number;
  message: string;
  winner: 'oyuncu' | 'dusman' | null;
  attackingCard: number | null;
  destroyedSlots: { side: 'player' | 'enemy'; index: number }[];
  damageFlash: 'player' | 'enemy' | null;
}

let cardIdCounter = 0;
function genId(): string {
  cardIdCounter++;
  return 'kart_' + cardIdCounter + '_' + Date.now().toString(36);
}

export const MONSTER_TEMPLATES: Omit<CardData, 'id'>[] = [
  // 15 Mistik Kart
  ...Array.from({ length: 15 }).map((_, i) => ({
    name: i === 0 ? "Kadim Ejderha Lordu" : i === 1 ? "Göklerin Efendisi" : i === 2 ? "Denizler Hakimi Kraken" : `Mistik Ejderha ${i + 1}`,
    description: "Kadim göklerin hakimi, mistik güçlerle donatılmış bir varlık.",
    attack: 3000 + (i * 100),
    defense: 2500 + (i * 80),
    imageKey: 'dragon' as const,
    rarity: 'mistik' as const,
    monsterType: 'Ejderha',
    cardType: 'canavar' as const,
  })),
  // 15 Epik Kart
  ...Array.from({ length: 15 }).map((_, i) => ({
    name: i === 0 ? "Gök Gürültüsü Ejderhası" : i === 1 ? "Kadim Orman Bekçisi" : i === 2 ? "Volkanik Kaplumbağa" : `Epik Savaşçı ${i + 1}`,
    description: "Savaş meydanlarının efsanevi kahramanı, durdurulamaz bir güç.",
    attack: 2400 + (i * 60),
    defense: 2000 + (i * 50),
    imageKey: 'assassin' as const,
    rarity: 'epik' as const,
    monsterType: 'Savaşçı',
    cardType: 'canavar' as const,
  })),
  // 15 Destansı Kart
  ...Array.from({ length: 15 }).map((_, i) => ({
    name: i === 0 ? "Buz Kristali Golemi" : i === 1 ? "Zümrüt Kanatlı Griffin" : i === 2 ? "Fırtına Kartalı" : `Destansı Muhafız ${i + 1}`,
    description: "Krallığın koruyucusu, sarsılmaz bir savunma hattı.",
    attack: 1800 + (i * 40),
    defense: 2800 + (i * 60),
    imageKey: 'healer' as const,
    rarity: 'destansi' as const,
    monsterType: 'Muhafız',
    cardType: 'canavar' as const,
  })),
  // 15 Klasik Kart
  ...Array.from({ length: 15 }).map((_, i) => ({
    name: i === 0 ? "Gölge Şövalyesi" : i === 1 ? "Alev İfriti" : i === 2 ? "Yıldız Işığı Perisi" : `Klasik Canavar ${i + 1}`,
    description: "Arenanın temel taşlarından biri, dengeli ve güvenilir.",
    attack: 1200 + (i * 30),
    defense: 1200 + (i * 30),
    imageKey: 'dragon' as const,
    rarity: 'klasik' as const,
    monsterType: 'Canavar',
    cardType: 'canavar' as const,
  }))
];

export const TRAP_TEMPLATES: Omit<CardData, 'id'>[] = [
  ...Array.from({ length: 15 }).map((_, i) => ({
    name: `Kadim Tuzak ${i + 1}`,
    description: `Rakip saldırdığında aktifleşen gizli bir tehlike.`,
    attack: 0,
    defense: 0,
    imageKey: 'assassin' as const,
    rarity: i % 4 === 0 ? 'mistik' : (i % 3 === 0 ? 'epik' : 'destansi'),
    cardType: 'tuzak' as const,
    faceDown: true,
  }))
];

export const SPELL_TEMPLATES: Omit<CardData, 'id'>[] = [
  {
    name: 'İyileştirici Işık',
    description: 'Yaşam puanlarını 800 birim yeniler.',
    attack: 0,
    defense: 0,
    imageKey: 'healer',
    rarity: 'klasik',
    cardType: 'buyu',
  },
  {
    name: 'Karanlık Yıldırım',
    description: 'Düşmana doğrudan 500 hasar verir.',
    attack: 500,
    defense: 0,
    imageKey: 'assassin',
    rarity: 'epik',
    cardType: 'buyu',
  },
  {
    name: 'Güç Patlaması',
    description: 'Bir canavarın saldırı gücünü bu tur 500 artırır.',
    attack: 0,
    defense: 0,
    imageKey: 'dragon',
    rarity: 'destansi',
    cardType: 'buyu',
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
  MONSTER_TEMPLATES.forEach(t => deck.push({ ...t, id: genId() }));
  TRAP_TEMPLATES.forEach(t => deck.push({ ...t, id: genId(), faceDown: true }));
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
    currentPhase: 'cekme',
    selectedHandCard: null,
    selectedFieldCard: null,
    turn: 1,
    message: 'Senin sıran! Bir kart çek.',
    winner: null,
    attackingCard: null,
    destroyedSlots: [],
    damageFlash: null,
  };
}

export function getRarityColor(rarity: Rarity): string {
  switch (rarity) {
    case 'mistik': return '#ef4444'; // Kırmızı
    case 'epik': return '#8b5cf6'; // Mor
    case 'destansi': return '#f59e0b'; // Altın
    case 'klasik':
    default: return '#94a3b8'; // Gümüş/Gri
  }
}

export function getRarityGlow(rarity: Rarity): string {
  switch (rarity) {
    case 'mistik': return 'rgba(239, 68, 68, 0.8)';
    case 'epik': return 'rgba(139, 92, 246, 0.8)';
    case 'destansi': return 'rgba(245, 158, 11, 0.8)';
    case 'klasik':
    default: return 'rgba(148, 163, 184, 0.3)';
  }
}

export function getCardTypeColor(cardType: CardType): string {
  switch (cardType) {
    case 'canavar': return '#f59e0b';
    case 'buyu': return '#06b6d4';
    case 'tuzak': return '#ef4444';
    default: return '#94a3b8';
  }
}
