import { Container, Graphics } from 'pixi.js';
import type { HoldemView } from '@ghostpoker/engine';
import { CardLayer, type CardPlacement, type Point } from '../../pixi/CardLayer.ts';
import {
  drawTable,
  LANDSCAPE,
  lerp,
  makeText,
  SeatBadge,
  seatPoint,
  type RendererContext,
  type TableLayout,
  type TableRenderer,
} from '../../pixi/table.ts';

export class HoldemRenderer implements TableRenderer {
  readonly root = new Container();
  private L: TableLayout = LANDSCAPE;
  private lastView: HoldemView | null = null;
  private table: Container;
  private cards: CardLayer;
  private badges: SeatBadge[] = [];
  private bets = new Container();
  /** 每個座位固定一組籌碼顯示，重複使用不重建 */
  private betChips: { root: Container; text: ReturnType<typeof makeText> }[] = [];
  private potText = makeText('', 22, 0xf5d76e, 'bold');
  private resultText = makeText('', 24, 0xffffff, 'bold');
  private dealerChip = new Container();

  constructor(ctx: RendererContext) {
    this.table = drawTable(this.L);
    this.cards = new CardLayer(ctx.textures, ctx.tweener, this.deck());
    const d = new Graphics().circle(0, 0, 13).fill(0xffffff).stroke({ width: 2, color: 0x222222 });
    const dt = makeText('D', 14, 0x111111, 'bold');
    this.dealerChip.addChild(d, dt);
    this.root.addChild(this.table, this.potText, this.bets, this.cards, this.resultText, this.dealerChip);
  }

  private deck(): Point {
    return { x: this.L.center.x, y: this.L.boardY - 150 };
  }

  setLayout(layout: TableLayout) {
    if (layout === this.L) return;
    this.L = layout;
    this.table.destroy({ children: true });
    this.table = drawTable(layout);
    this.root.addChildAt(this.table, 0);
    this.cards.setDefaultSpawn(this.deck());
    if (this.lastView) this.update(this.lastView);
  }

  private badgePos(v: HoldemView, i: number): Point {
    return i === v.you ? this.L.youBadge : seatPoint(this.L, i, v.you, v.seats.length, 1.02);
  }

  update(raw: unknown) {
    const v = raw as HoldemView;
    this.lastView = v;
    const L = this.L;
    const n = v.seats.length;
    while (this.badges.length < n) {
      const b = new SeatBadge();
      this.badges.push(b);
      this.root.addChildAt(b, 1);
      const chip = new Container();
      chip.addChild(new Graphics().circle(0, 0, 11).fill(0xd94848).stroke({ width: 3, color: 0xffffff, alpha: 0.8 }));
      const text = makeText('', 15, 0xffffff, 'bold');
      text.x = 30;
      chip.addChild(text);
      this.bets.addChild(chip);
      this.betChips.push({ root: chip, text });
    }

    // 底池與結算文字放在公牌下方（兩者不會同時出現）
    this.potText.position.set(L.center.x, L.boardY + 84);
    this.resultText.position.set(L.center.x, L.boardY + 84);

    const winners = new Set(v.result?.pots.flatMap((p) => p.winners) ?? []);
    // 攤牌時把贏家組成牌型的那五張微微抬起
    const bestCards = new Set(v.result?.showdown ? [...winners].flatMap((w) => v.result!.hands[w]?.cards ?? []) : []);

    const placements: CardPlacement[] = [];
    v.board.forEach((c, i) =>
      placements.push({
        key: `board-${v.handNo}-${i}`,
        card: c,
        x: L.center.x + (i - 2) * L.boardGap,
        y: L.boardY - (bestCards.has(c) ? 14 : 0),
        scale: L.boardScale,
      }),
    );

    v.seats.forEach((seat, i) => {
      const isYou = i === v.you;
      const bp = this.badgePos(v, i);
      const handName = v.result?.hands[i]?.name;
      this.badges[i].position.set(bp.x, bp.y);
      this.badges[i].set({
        name: isYou ? `${seat.name}（你）` : seat.name,
        sub: seat.out ? '出局' : `$ ${seat.chips}`,
        status: winners.has(i) ? `🏆 ${handName ?? '贏'}` : handName ?? (seat.allIn ? '全下' : seat.lastText),
        active: v.toAct === i,
        dim: seat.out || seat.folded,
        isYou,
      });

      // 底牌
      const anchor = isYou ? L.youCards : lerp(L.center, bp, 0.58);
      const scale = isYou ? L.youScale : L.otherScale;
      const gap = 40 * scale;
      // 棄牌的牌收回牌堆（自己的保留、變暗）
      const hole = seat.folded && !isYou ? [] : seat.hole;
      hole.forEach((c, k) => {
        const winning = c !== null && winners.has(i) && bestCards.has(c);
        placements.push({
          key: `hole-${v.handNo}-${i}-${k}`,
          card: c,
          x: anchor.x + (k - 0.5) * gap,
          y: anchor.y - (winning ? 14 : 0),
          rotation: (k - 0.5) * 0.12,
          scale,
          dim: seat.folded,
        });
      });

      // 下注籌碼
      const chip = this.betChips[i];
      chip.root.visible = seat.bet > 0;
      if (seat.bet > 0) {
        const p = isYou ? { x: L.center.x + 110, y: L.youCards.y - 20 } : lerp(L.center, bp, 0.32);
        chip.text.text = String(seat.bet);
        chip.root.position.set(p.x - 12, p.y);
      }
    });

    // 牌收回牌堆
    this.cards.sync(placements, () => this.deck());

    const dp = this.badgePos(v, v.dealer);
    this.dealerChip.position.set(dp.x + 96, dp.y - 18);
    this.dealerChip.visible = v.phase !== 'gameOver';

    this.potText.text = v.pot > 0 ? `底池 ${v.pot}` : '';
    this.resultText.text =
      v.phase === 'handOver' && v.result
        ? v.result.pots.map((p) => `${p.winners.map((w) => v.seats[w].name).join('、')} 贏得 ${p.amount}${p.handName ? `（${p.handName}）` : ''}`).join('\n')
        : '';
  }

  destroy() {
    this.cards.clear();
    this.root.destroy({ children: true });
  }
}
