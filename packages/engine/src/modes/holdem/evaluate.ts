import { rankValue, suitOf, type CardCode } from '../../core/cards.ts';

export const HAND_NAMES = ['高牌', '一對', '兩對', '三條', '順子', '同花', '葫蘆', '四條', '同花順'] as const;

export interface HandScore {
  /** 可直接比大小的分數，越大越好。 */
  score: number;
  category: number;
  name: string;
  cards: CardCode[];
}

/** 5 張牌的分數：牌型 * 16^5 + 五個比較用點數（base 16）。 */
export function score5(cards: CardCode[]): number {
  const values = cards.map(rankValue).sort((a, b) => b - a);
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]));

  const unique = [...new Set(values)];
  let straightHigh = 0;
  if (unique.length === 5) {
    if (unique[0] - unique[4] === 4) straightHigh = unique[0];
    else if (unique.join() === '14,5,4,3,2') straightHigh = 5; // A-2-3-4-5
  }

  // 依「張數多 → 點數大」排序，作為比較順序
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const shape = groups.map((g) => g[1]).join('');
  const ordered = groups.flatMap(([v, n]) => Array<number>(n).fill(v));

  let category: number;
  let kickers = ordered;
  if (straightHigh && flush) [category, kickers] = [8, [straightHigh]];
  else if (shape === '41') category = 7;
  else if (shape === '32') category = 6;
  else if (flush) category = 5;
  else if (straightHigh) [category, kickers] = [4, [straightHigh]];
  else if (shape === '311') category = 3;
  else if (shape === '221') category = 2;
  else if (shape === '2111') category = 1;
  else category = 0;

  let score = category;
  for (let i = 0; i < 5; i++) score = score * 16 + (kickers[i] ?? 0);
  return score;
}

/** 從 5~7 張牌中挑出最好的 5 張。 */
export function bestHand(cards: CardCode[]): HandScore {
  let best: HandScore | null = null;
  const n = cards.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const five = [cards[a], cards[b], cards[c], cards[d], cards[e]];
            const score = score5(five);
            if (!best || score > best.score) {
              const category = Math.floor(score / 16 ** 5);
              best = { score, category, name: HAND_NAMES[category], cards: five };
            }
          }
  if (!best) throw new Error('bestHand 需要至少 5 張牌');
  return best;
}
