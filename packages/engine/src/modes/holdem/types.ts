import type { CardCode } from '../../core/cards.ts';

export interface HoldemOptions {
  startingChips: number;
  smallBlind: number;
  bigBlind: number;
}

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
/** betting: 等玩家下注；dealing: 等系統發下一條街；handOver: 這手結束、等開新手；gameOver: 只剩一人有籌碼。 */
export type HoldemPhase = 'betting' | 'dealing' | 'handOver' | 'gameOver';

export interface HoldemSeat {
  id: string;
  name: string;
  isBot: boolean;
  chips: number;
  hole: CardCode[];
  /** 本條街已下注 */
  bet: number;
  /** 本手總投入（算邊池用） */
  totalBet: number;
  folded: boolean;
  allIn: boolean;
  acted: boolean;
  /** 籌碼歸零、已出局 */
  out: boolean;
  /** 本條街最後一個動作，給畫面顯示 */
  lastText: string;
}

export interface PotResult {
  amount: number;
  winners: number[];
  handName: string | null;
}

export interface HandResult {
  pots: PotResult[];
  showdown: boolean;
  /** 攤牌時各座位的最佳牌型 */
  hands: Record<number, { name: string; cards: CardCode[] }>;
}

export interface HoldemState {
  mode: 'holdem';
  options: HoldemOptions;
  seats: HoldemSeat[];
  deck: CardCode[];
  board: CardCode[];
  dealer: number;
  toAct: number;
  currentBet: number;
  minRaise: number;
  street: Street;
  phase: HoldemPhase;
  handNo: number;
  rngState: number;
  result: HandResult | null;
  log: string[];
}

export type HoldemAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  /** to = 本條街加注後的總下注額 */
  | { type: 'raise'; to: number };

export interface HoldemLegal {
  canCheck: boolean;
  callAmount: number;
  canRaise: boolean;
  minRaiseTo: number;
  maxRaiseTo: number;
}

export interface HoldemSeatView {
  id: string;
  name: string;
  isBot: boolean;
  chips: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  out: boolean;
  lastText: string;
  /** null = 看不到的牌背 */
  hole: (CardCode | null)[];
}

export interface HoldemView {
  mode: 'holdem';
  you: number;
  seats: HoldemSeatView[];
  board: CardCode[];
  pot: number;
  dealer: number;
  toAct: number;
  currentBet: number;
  street: Street;
  phase: HoldemPhase;
  handNo: number;
  result: HandResult | null;
  legal: HoldemLegal | null;
  bigBlind: number;
  log: string[];
}
