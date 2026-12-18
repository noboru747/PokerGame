import { cardLabel, makeDeck } from '../../core/cards.ts';
import { Rng } from '../../core/rng.ts';
import { RuleError, type PlayerInfo } from '../../core/types.ts';
import { bestHand, type HandScore } from './evaluate.ts';
import type { HoldemAction, HoldemOptions, HoldemSeat, HoldemState, PotResult } from './types.ts';

const LOG_LIMIT = 60;

const inHand = (s: HoldemSeat) => !s.out && !s.folded;
const canAct = (s: HoldemSeat) => inHand(s) && !s.allIn;

function log(s: HoldemState, line: string) {
  s.log.push(line);
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
}

function nextSeat(s: HoldemState, from: number, pred: (seat: HoldemSeat) => boolean): number {
  const n = s.seats.length;
  for (let i = 1; i <= n; i++) {
    const idx = (((from + i) % n) + n) % n;
    if (pred(s.seats[idx])) return idx;
  }
  return -1;
}

function pay(seat: HoldemSeat, amount: number) {
  const paid = Math.min(amount, seat.chips);
  seat.chips -= paid;
  seat.bet += paid;
  seat.totalBet += paid;
  if (seat.chips === 0) seat.allIn = true;
  return paid;
}

export function setupHoldem(players: PlayerInfo[], options: HoldemOptions, seed: number): HoldemState {
  const rng = new Rng(seed);
  const s: HoldemState = {
    mode: 'holdem',
    options: { ...options },
    seats: players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      chips: options.startingChips,
      hole: [],
      bet: 0,
      totalBet: 0,
      folded: false,
      allIn: false,
      acted: false,
      out: false,
      lastText: '',
    })),
    deck: [],
    board: [],
    dealer: rng.int(players.length) - 1, // startHand 會往下一位移動
    toAct: -1,
    currentBet: 0,
    minRaise: options.bigBlind,
    street: 'preflop',
    phase: 'handOver',
    handNo: 0,
    rngState: rng.state,
    result: null,
    log: [],
  };
  startHand(s);
  return s;
}

function startHand(s: HoldemState) {
  for (const seat of s.seats) if (seat.chips <= 0) seat.out = true;
  const alive = s.seats.filter((x) => !x.out);
  if (alive.length < 2) {
    s.phase = 'gameOver';
    s.toAct = -1;
    if (alive[0]) log(s, `🏆 ${alive[0].name} 贏下整場！`);
    return;
  }

  s.handNo++;
  s.result = null;
  s.board = [];
  s.street = 'preflop';
  for (const seat of s.seats) {
    Object.assign(seat, { hole: [], bet: 0, totalBet: 0, folded: false, allIn: false, acted: false, lastText: '' });
  }
  s.dealer = nextSeat(s, s.dealer, (x) => !x.out);

  const rng = new Rng(s.rngState);
  s.deck = rng.shuffle(makeDeck());
  s.rngState = rng.state;
  for (let round = 0; round < 2; round++) {
    let idx = s.dealer;
    for (let k = 0; k < alive.length; k++) {
      idx = nextSeat(s, idx, (x) => !x.out);
      s.seats[idx].hole.push(s.deck.pop()!);
    }
  }

  // 單挑時莊家是小盲
  const sb = alive.length === 2 ? s.dealer : nextSeat(s, s.dealer, (x) => !x.out);
  const bb = nextSeat(s, sb, (x) => !x.out);
  pay(s.seats[sb], s.options.smallBlind);
  pay(s.seats[bb], s.options.bigBlind);
  s.seats[sb].lastText = '小盲';
  s.seats[bb].lastText = '大盲';
  s.currentBet = Math.max(s.seats[sb].bet, s.seats[bb].bet);
  s.minRaise = s.options.bigBlind;
  log(s, `── 第 ${s.handNo} 手，莊家 ${s.seats[s.dealer].name} ──`);

  beginStreet(s, bb);
}

/** 新的一條街開始：需要下注就進 betting，否則交給系統直接發下一張。 */
function beginStreet(s: HoldemState, actFrom: number) {
  const actors = s.seats.filter(canAct);
  const needsBetting = actors.length >= 2 || (actors.length === 1 && actors[0].bet < s.currentBet);
  if (needsBetting) {
    s.phase = 'betting';
    s.toAct = nextSeat(s, actFrom, canAct);
  } else if (s.street === 'river') {
    showdown(s);
  } else {
    s.phase = 'dealing';
    s.toAct = -1;
  }
}

export function applyHoldem(prev: HoldemState, playerId: string, action: HoldemAction): HoldemState {
  if (prev.phase !== 'betting') throw new RuleError('現在不能下注');
  if (prev.seats[prev.toAct]?.id !== playerId) throw new RuleError('還沒輪到你');

  const s = structuredClone(prev);
  const seat = s.seats[s.toAct];
  const toCall = s.currentBet - seat.bet;
  let text: string;

  switch (action.type) {
    case 'fold':
      seat.folded = true;
      text = '棄牌';
      break;
    case 'check':
      if (toCall > 0) throw new RuleError(`需要跟注 ${toCall}`);
      text = '過牌';
      break;
    case 'call': {
      if (toCall <= 0) {
        text = '過牌';
        break;
      }
      const paid = pay(seat, toCall);
      text = seat.allIn ? `全下 ${paid}` : `跟注 ${paid}`;
      break;
    }
    case 'raise': {
      const to = Math.floor(action.to);
      const max = seat.bet + seat.chips;
      if (to > max) throw new RuleError('籌碼不夠');
      if (to <= s.currentBet) throw new RuleError('加注金額必須大於目前下注');
      const increment = to - s.currentBet;
      if (increment < s.minRaise && to < max) throw new RuleError(`最少要加到 ${s.currentBet + s.minRaise}`);
      pay(seat, to - seat.bet);
      if (increment >= s.minRaise) s.minRaise = increment;
      s.currentBet = to;
      for (const other of s.seats) if (other !== seat && canAct(other)) other.acted = false;
      text = seat.allIn ? `全下 ${to}` : `加注到 ${to}`;
      break;
    }
    default:
      throw new RuleError('未知的動作');
  }

  seat.acted = true;
  seat.lastText = text;
  log(s, `${seat.name} ${text}`);
  afterAction(s);
  return s;
}

function afterAction(s: HoldemState) {
  const live = s.seats.filter(inHand);
  if (live.length === 1) {
    awardUncontested(s, s.seats.indexOf(live[0]));
    return;
  }
  const done = s.seats.filter(canAct).every((x) => x.acted && x.bet === s.currentBet);
  if (!done) {
    s.toAct = nextSeat(s, s.toAct, canAct);
    return;
  }
  // 收這條街的注
  for (const seat of s.seats) {
    seat.bet = 0;
    seat.acted = false;
  }
  s.currentBet = 0;
  s.minRaise = s.options.bigBlind;
  s.toAct = -1;
  if (s.street === 'river') showdown(s);
  else s.phase = 'dealing';
}

export function systemStepHoldem(prev: HoldemState): HoldemState {
  const s = structuredClone(prev);
  if (s.phase === 'handOver') {
    startHand(s);
  } else if (s.phase === 'dealing') {
    s.deck.pop(); // burn
    const n = s.street === 'preflop' ? 3 : 1;
    const dealt = s.deck.splice(-n, n);
    s.board.push(...dealt);
    s.street = s.street === 'preflop' ? 'flop' : s.street === 'flop' ? 'turn' : 'river';
    for (const seat of s.seats) if (inHand(seat) && !seat.allIn) seat.lastText = '';
    log(s, `${{ flop: '翻牌', turn: '轉牌', river: '河牌' }[s.street as 'flop']}：${dealt.map(cardLabel).join(' ')}`);
    beginStreet(s, s.dealer);
  }
  return s;
}

function awardUncontested(s: HoldemState, winner: number) {
  const amount = s.seats.reduce((sum, x) => sum + x.totalBet, 0);
  s.seats[winner].chips += amount;
  s.result = { pots: [{ amount, winners: [winner], handName: null }], showdown: false, hands: {} };
  log(s, `${s.seats[winner].name} 贏得 ${amount}（其他人都棄牌）`);
  endHand(s);
}

function showdown(s: HoldemState) {
  s.street = 'showdown';
  const live = s.seats.map((x, i) => i).filter((i) => inHand(s.seats[i]));
  const scores = new Map<number, HandScore>();
  for (const i of live) scores.set(i, bestHand([...s.seats[i].hole, ...s.board]));

  // 邊池：依還在牌局中的玩家投入額分層
  const levels = [...new Set(live.map((i) => s.seats[i].totalBet))].filter((v) => v > 0).sort((a, b) => a - b);
  const pots: { amount: number; eligible: number[] }[] = [];
  let prevLevel = 0;
  for (const level of levels) {
    const amount = s.seats.reduce((sum, x) => sum + Math.max(0, Math.min(x.totalBet, level) - prevLevel), 0);
    pots.push({ amount, eligible: live.filter((i) => s.seats[i].totalBet >= level) });
    prevLevel = level;
  }
  // 棄牌者超出最高層的投入（理論上不會發生），併入最後一個池
  const leftover = s.seats.reduce((sum, x) => sum + Math.max(0, x.totalBet - prevLevel), 0);
  if (leftover && pots.length) pots[pots.length - 1].amount += leftover;

  const results: PotResult[] = [];
  for (const pot of pots) {
    if (pot.amount === 0) continue;
    const top = Math.max(...pot.eligible.map((i) => scores.get(i)!.score));
    // 零頭給莊家左手邊第一位贏家
    const winners = pot.eligible
      .filter((i) => scores.get(i)!.score === top)
      .sort((a, b) => ((a - s.dealer - 1 + 99 * s.seats.length) % s.seats.length) - ((b - s.dealer - 1 + 99 * s.seats.length) % s.seats.length));
    const share = Math.floor(pot.amount / winners.length);
    winners.forEach((w, k) => (s.seats[w].chips += share + (k < pot.amount % winners.length ? 1 : 0)));
    results.push({ amount: pot.amount, winners, handName: scores.get(winners[0])!.name });
    log(s, `${winners.map((w) => s.seats[w].name).join('、')} 以 ${scores.get(winners[0])!.name} 贏得 ${pot.amount}`);
  }

  s.result = {
    pots: results,
    showdown: true,
    hands: Object.fromEntries(live.map((i) => [i, { name: scores.get(i)!.name, cards: scores.get(i)!.cards }])),
  };
  endHand(s);
}

function endHand(s: HoldemState) {
  s.phase = 'handOver';
  s.toAct = -1;
  for (const seat of s.seats) {
    seat.bet = 0;
    if (seat.chips <= 0 && !seat.out) log(s, `${seat.name} 籌碼歸零出局`);
  }
}
