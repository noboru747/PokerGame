import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestHand, holdemMode, oldMaidMode, SYSTEM, type AnyGameMode, type PlayerInfo } from '../src/index.ts';

const players = (n: number): PlayerInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isBot: true }));

function seeded(seed: number) {
  let x = seed;
  return () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

/** 全部交給 bot 打到結束，回傳最終 state 與步數。 */
function playOut(mode: AnyGameMode, n: number, seed: number, maxSteps = 20000, check?: (s: any) => void) {
  const random = seeded(seed);
  let s = mode.setup(players(n), mode.defaultOptions, seed);
  let steps = 0;
  for (; steps < maxSteps; steps++) {
    const actor = mode.currentActor(s);
    if (actor === null) break;
    if (actor === SYSTEM) s = mode.systemStep(s);
    else s = mode.apply(s, actor, mode.botAction(mode.view(s, actor), actor, random));
    check?.(s);
  }
  return { s, steps };
}

test('牌型判斷', () => {
  const cases: [string[], string][] = [
    [['AS', 'KS', 'QS', 'JS', 'TS', '2D', '3C'], '同花順'],
    [['AS', '2D', '3C', '4H', '5S', 'KD', 'KC'], '順子'],
    [['9S', '9D', '9C', '4H', '4S', 'KD', '2C'], '葫蘆'],
    [['9S', '9D', '4C', '4H', '2S', '2D', 'AC'], '兩對'],
    [['2H', '7H', '9H', 'JH', 'KH', 'AS', 'AD'], '同花'],
  ];
  for (const [cards, name] of cases) assert.equal(bestHand(cards).name, name, cards.join(' '));
  // A-5 順子小於 2-6 順子
  assert.ok(bestHand(['AS', '2D', '3C', '4H', '5S']).score < bestHand(['6S', '2D', '3C', '4H', '5S']).score);
  // 踢腳
  assert.ok(bestHand(['AS', 'AD', 'KC', '4H', '5S']).score > bestHand(['AH', 'AC', 'QC', '4D', '5D']).score);
});

test('德州撲克：bot 打到分出勝負，籌碼守恆', () => {
  for (const n of [2, 3, 6]) {
    for (const seed of [1, 42, 2026]) {
      const total = n * holdemMode.defaultOptions.startingChips;
      const { s, steps } = playOut(holdemMode, n, seed, 50000, (st) => {
        const chips = st.seats.reduce((sum: number, x: any) => sum + x.chips + (st.phase === 'betting' || st.phase === 'dealing' ? x.totalBet : 0), 0);
        assert.equal(chips, total, `籌碼不守恆 n=${n} seed=${seed} hand=${st.handNo}`);
        for (const x of st.seats) assert.ok(x.chips >= 0);
      });
      assert.equal(s.phase, 'gameOver', `n=${n} seed=${seed} 跑了 ${steps} 步沒結束`);
      assert.equal(s.seats.filter((x: any) => !x.out).length, 1);
    }
  }
});

test('德州撲克：視圖不洩漏別人的底牌', () => {
  const s = holdemMode.setup(players(4), holdemMode.defaultOptions, 7);
  const v = holdemMode.view(s, 'p0');
  assert.equal(v.seats[0].hole.filter(Boolean).length, 2);
  for (const seat of v.seats.slice(1)) assert.deepEqual(seat.hole, [null, null]);
  assert.ok(!JSON.stringify(v).includes(s.seats[1].hole[0]));
});

test('抽鬼牌：打到最後只剩拿鬼牌的人', () => {
  for (const n of [2, 4, 6]) {
    for (const seed of [3, 99]) {
      const { s } = playOut(oldMaidMode, n, seed);
      assert.equal(s.phase, 'gameOver');
      assert.notEqual(s.loser, null);
      assert.deepEqual(s.players[s.loser].hand, ['JK']);
      assert.equal(s.discard.length, 52);
    }
  }
});
