import { cardLabel, isJoker, makeDeck, rankOf, rankValue, type CardCode } from '../../core/cards.ts';
import { Rng } from '../../core/rng.ts';
import { RuleError, SYSTEM, type GameModeDef, type PlayerInfo } from '../../core/types.ts';

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface OldMaidOptions {}

/** discarding: 發完牌等系統丟出成對的牌；playing: 輪流抽牌；gameOver: 剩一人拿著鬼牌。 */
export type OldMaidPhase = 'discarding' | 'playing' | 'gameOver';

export interface OldMaidPlayer {
  id: string;
  name: string;
  isBot: boolean;
  hand: CardCode[];
  /** 第幾個出完牌（1 起算），還沒出完為 null */
  finishedRank: number | null;
}

export interface OldMaidMove {
  from: number;
  to: number;
  index: number;
}

export interface PairDiscard {
  player: number;
  cards: [CardCode, CardCode];
}

export interface OldMaidState {
  mode: 'oldmaid';
  players: OldMaidPlayer[];
  turn: number;
  phase: OldMaidPhase;
  discard: CardCode[];
  lastMove: OldMaidMove | null;
  lastPairs: PairDiscard[];
  finishOrder: number[];
  loser: number | null;
  rngState: number;
  log: string[];
}

export type OldMaidAction = { type: 'draw'; index: number };

export interface OldMaidPlayerView {
  id: string;
  name: string;
  isBot: boolean;
  count: number;
  /** 自己的牌依點數排好；別人的只有牌背 (null) */
  hand: (CardCode | null)[];
  finishedRank: number | null;
}

export interface OldMaidView {
  mode: 'oldmaid';
  you: number;
  players: OldMaidPlayerView[];
  turn: number;
  /** 這回合被抽牌的人 */
  target: number;
  phase: OldMaidPhase;
  discard: CardCode[];
  lastMove: OldMaidMove | null;
  lastPairs: PairDiscard[];
  loser: number | null;
  log: string[];
}

const hasCards = (p: OldMaidPlayer) => p.hand.length > 0;

function nextWithCards(s: OldMaidState, from: number): number {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n;
    if (hasCards(s.players[idx]) && idx !== from) return idx;
  }
  return -1;
}

function log(s: OldMaidState, line: string) {
  s.log.push(line);
  if (s.log.length > 60) s.log.splice(0, s.log.length - 60);
}

/** 丟掉手上所有同點數的對子（鬼牌永遠湊不成對）。 */
function discardPairs(s: OldMaidState, idx: number): PairDiscard[] {
  const p = s.players[idx];
  const byRank = new Map<string, CardCode[]>();
  for (const c of p.hand) if (!isJoker(c)) byRank.set(rankOf(c), [...(byRank.get(rankOf(c)) ?? []), c]);
  const pairs: PairDiscard[] = [];
  for (const cards of byRank.values()) {
    for (let k = 0; k + 1 < cards.length; k += 2) pairs.push({ player: idx, cards: [cards[k], cards[k + 1]] });
  }
  const gone = new Set(pairs.flatMap((x) => x.cards));
  p.hand = p.hand.filter((c) => !gone.has(c));
  s.discard.push(...gone);
  return pairs;
}

function settle(s: OldMaidState, order: number[]) {
  for (const idx of order) {
    const p = s.players[idx];
    if (!hasCards(p) && p.finishedRank === null) {
      s.finishOrder.push(idx);
      p.finishedRank = s.finishOrder.length;
      log(s, `🎉 ${p.name} 第 ${p.finishedRank} 個脫手`);
    }
  }
  const remaining = s.players.filter(hasCards);
  if (remaining.length <= 1) {
    s.phase = 'gameOver';
    s.loser = remaining[0] ? s.players.indexOf(remaining[0]) : null;
    if (remaining[0]) log(s, `👻 ${remaining[0].name} 拿著鬼牌輸了！`);
  }
}

function setup(players: PlayerInfo[], _o: OldMaidOptions, seed: number): OldMaidState {
  const rng = new Rng(seed);
  const deck = rng.shuffle(makeDeck({ jokers: 1 }));
  const hands: CardCode[][] = players.map(() => []);
  deck.forEach((c, i) => hands[i % players.length].push(c));
  return {
    mode: 'oldmaid',
    players: players.map((p, i) => ({ id: p.id, name: p.name, isBot: p.isBot, hand: hands[i], finishedRank: null })),
    turn: rng.int(players.length),
    phase: 'discarding',
    discard: [],
    lastMove: null,
    lastPairs: [],
    finishOrder: [],
    loser: null,
    rngState: rng.state,
    log: ['發牌完成，先丟掉手上的對子'],
  };
}

function systemStep(prev: OldMaidState): OldMaidState {
  if (prev.phase !== 'discarding') return prev;
  const s = structuredClone(prev);
  s.lastPairs = s.players.flatMap((_, i) => discardPairs(s, i));
  s.phase = 'playing';
  settle(s, s.players.map((_, i) => i));
  if (s.phase === 'playing' && !hasCards(s.players[s.turn])) s.turn = nextWithCards(s, s.turn);
  if (s.phase === 'playing') log(s, `由 ${s.players[s.turn].name} 先抽`);
  return s;
}

function apply(prev: OldMaidState, playerId: string, action: OldMaidAction): OldMaidState {
  if (prev.phase !== 'playing') throw new RuleError('現在不能抽牌');
  if (prev.players[prev.turn].id !== playerId) throw new RuleError('還沒輪到你');
  if (action.type !== 'draw') throw new RuleError('未知的動作');

  const s = structuredClone(prev);
  const to = s.turn;
  const from = nextWithCards(s, to);
  const source = s.players[from];
  if (!Number.isInteger(action.index) || action.index < 0 || action.index >= source.hand.length) {
    throw new RuleError('沒有這張牌');
  }

  const [card] = source.hand.splice(action.index, 1);
  const drawer = s.players[to];
  drawer.hand.push(card);
  s.lastMove = { from, to, index: action.index };
  s.lastPairs = discardPairs(s, to);

  // 拿到新牌的人洗一下手牌，別人無法從位置追蹤那張牌
  const rng = new Rng(s.rngState);
  rng.shuffle(drawer.hand);
  s.rngState = rng.state;

  const paired = s.lastPairs.length > 0;
  log(s, `${drawer.name} 抽了 ${source.name} 一張牌${paired ? `，湊成 ${s.lastPairs[0].cards.map(cardLabel).join(' ')} 丟掉` : ''}`);

  settle(s, [from, to]);
  if (s.phase === 'playing') s.turn = nextWithCards(s, to);
  return s;
}

function view(s: OldMaidState, viewerId: string): OldMaidView {
  const you = s.players.findIndex((p) => p.id === viewerId);
  return {
    mode: 'oldmaid',
    you,
    players: s.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      count: p.hand.length,
      hand: i === you ? [...p.hand].sort((a, b) => rankValue(a) - rankValue(b)) : p.hand.map(() => null),
      finishedRank: p.finishedRank,
    })),
    turn: s.turn,
    target: s.phase === 'playing' ? nextWithCards(s, s.turn) : -1,
    phase: s.phase,
    discard: [...s.discard],
    lastMove: s.lastMove,
    lastPairs: s.lastPairs,
    loser: s.loser,
    log: s.log.slice(-30),
  };
}

export const oldMaidMode: GameModeDef<OldMaidState, OldMaidAction, OldMaidView, OldMaidOptions> = {
  id: 'oldmaid',
  name: '抽鬼牌',
  description: '52 張加一張鬼牌。輪流抽下家的牌、湊對就丟，最後拿著鬼牌的人輸。',
  minPlayers: 2,
  maxPlayers: 6,
  defaultOptions: {},
  setup,
  currentActor: (s) => (s.phase === 'gameOver' ? null : s.phase === 'discarding' ? SYSTEM : s.players[s.turn].id),
  apply,
  systemStep,
  systemDelay: () => 1800,
  view,
  botAction: (v, _id, random) => ({ type: 'draw', index: Math.floor(random() * v.players[v.target].count) }),
  isFinishedFor: (s) => s.phase === 'gameOver',
};
