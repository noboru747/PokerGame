/** 牌以兩字元字串表示：點數 + 花色，例如 "AS"、"TH"。鬼牌為 "JK"。 */
export type CardCode = string;

export const SUITS = ['S', 'H', 'D', 'C'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
export type Rank = (typeof RANKS)[number];

export const JOKER: CardCode = 'JK';

export function makeDeck(opts: { jokers?: number } = {}): CardCode[] {
  const deck: CardCode[] = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  for (let i = 0; i < (opts.jokers ?? 0); i++) deck.push(JOKER);
  return deck;
}

export function isJoker(c: CardCode): boolean {
  return c === JOKER;
}

/** 鬼牌回傳 'X'，避免和 J 撞名。 */
export function rankOf(c: CardCode): Rank | 'X' {
  return isJoker(c) ? 'X' : (c[0] as Rank);
}

export function suitOf(c: CardCode): Suit | null {
  return isJoker(c) ? null : (c[1] as Suit);
}

/** 2..14 (A=14)，鬼牌 99。 */
export function rankValue(c: CardCode): number {
  return isJoker(c) ? 99 : RANKS.indexOf(c[0] as Rank) + 2;
}

const SUIT_SYMBOL: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };

export function suitSymbol(s: Suit): string {
  return SUIT_SYMBOL[s];
}

export function cardLabel(c: CardCode): string {
  if (isJoker(c)) return '鬼牌';
  const r = c[0] === 'T' ? '10' : c[0];
  return r + SUIT_SYMBOL[c[1] as Suit];
}
