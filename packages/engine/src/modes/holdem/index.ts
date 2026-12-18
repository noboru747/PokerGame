import { rankValue, suitOf } from '../../core/cards.ts';
import { SYSTEM, type GameModeDef } from '../../core/types.ts';
import { bestHand } from './evaluate.ts';
import { applyHoldem, setupHoldem, systemStepHoldem } from './rules.ts';
import type { HoldemAction, HoldemOptions, HoldemState, HoldemView } from './types.ts';

export * from './types.ts';
export { bestHand, score5, HAND_NAMES } from './evaluate.ts';

function viewHoldem(s: HoldemState, viewerId: string): HoldemView {
  const you = s.seats.findIndex((x) => x.id === viewerId);
  const me = s.seats[you];
  const revealed = s.result?.showdown ? new Set(Object.keys(s.result.hands).map(Number)) : new Set<number>();

  let legal: HoldemView['legal'] = null;
  if (s.phase === 'betting' && s.toAct === you && me) {
    const toCall = s.currentBet - me.bet;
    const maxRaiseTo = me.bet + me.chips;
    legal = {
      canCheck: toCall <= 0,
      callAmount: Math.min(Math.max(toCall, 0), me.chips),
      canRaise: me.chips > toCall,
      minRaiseTo: Math.min(s.currentBet + s.minRaise, maxRaiseTo),
      maxRaiseTo,
    };
  }

  return {
    mode: 'holdem',
    you,
    seats: s.seats.map((x, i) => ({
      id: x.id,
      name: x.name,
      isBot: x.isBot,
      chips: x.chips,
      bet: x.bet,
      folded: x.folded,
      allIn: x.allIn,
      out: x.out,
      lastText: x.lastText,
      hole: i === you || revealed.has(i) ? [...x.hole] : x.hole.map(() => null),
    })),
    board: [...s.board],
    pot: s.phase === 'handOver' || s.phase === 'gameOver' ? 0 : s.seats.reduce((sum, x) => sum + x.totalBet, 0),
    dealer: s.dealer,
    toAct: s.toAct,
    currentBet: s.currentBet,
    street: s.street,
    phase: s.phase,
    handNo: s.handNo,
    result: s.result,
    legal,
    bigBlind: s.options.bigBlind,
    log: s.log.slice(-30),
  };
}

/** 0~1 的手牌強度估計。翻牌前用簡化版 Chen 公式，翻牌後看牌型。 */
function handStrength(v: HoldemView): number {
  const hole = v.seats[v.you].hole as string[];
  if (v.board.length === 0) {
    const [a, b] = hole.map(rankValue).sort((x, y) => y - x);
    let pts = Math.max(a / 2, a >= 11 ? a - 6 : 0);
    if (a === b) pts = Math.max(pts * 2, 5);
    if (suitOf(hole[0]) === suitOf(hole[1])) pts += 2;
    const gap = a - b;
    if (gap > 1) pts -= [0, 0, 1, 2, 4][Math.min(gap, 4)] ?? 5;
    return Math.max(0, Math.min(1, pts / 20));
  }
  const mine = bestHand([...hole, ...v.board]);
  const boardOnly = v.board.length >= 5 ? bestHand(v.board).category : -1;
  const base = [0.15, 0.45, 0.65, 0.75, 0.82, 0.86, 0.92, 0.97, 1][mine.category];
  // 牌型全來自公牌時，大家都有，打折
  return mine.category === boardOnly ? base * 0.5 : base;
}

function botHoldem(v: HoldemView, _botId: string, random: () => number): HoldemAction {
  const legal = v.legal;
  if (!legal) return { type: 'check' };
  const strength = handStrength(v);
  const r = random();
  const toCall = legal.callAmount;
  const potOdds = toCall / (v.pot + toCall || 1);

  const raiseTo = (fraction: number) => {
    const target = v.currentBet + Math.max(v.bigBlind, Math.floor(v.pot * fraction));
    return Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, target));
  };

  if (legal.canRaise && (strength > 0.8 ? r < 0.7 : strength > 0.6 ? r < 0.3 : r < 0.05)) {
    return { type: 'raise', to: raiseTo(0.5 + random() * 0.5) };
  }
  if (legal.canCheck) return { type: 'check' };
  if (strength + 0.1 > potOdds || r < 0.08) return { type: 'call' };
  return { type: 'fold' };
}

export const holdemMode: GameModeDef<HoldemState, HoldemAction, HoldemView, HoldemOptions> = {
  id: 'holdem',
  name: '德州撲克',
  description: '無限注德州撲克。兩張底牌 + 五張公牌，組出最大的五張。',
  minPlayers: 2,
  maxPlayers: 6,
  defaultOptions: { startingChips: 1000, smallBlind: 10, bigBlind: 20 },
  setup: setupHoldem,
  currentActor: (s) => (s.phase === 'gameOver' ? null : s.phase === 'betting' ? s.seats[s.toAct].id : SYSTEM),
  apply: applyHoldem,
  systemStep: systemStepHoldem,
  systemDelay: (s) => (s.phase === 'handOver' ? (s.result?.showdown ? 3500 : 2000) : 900),
  view: viewHoldem,
  botAction: botHoldem,
  isFinishedFor: (s, id) => s.phase === 'gameOver' || !!s.seats.find((x) => x.id === id)?.out,
};
