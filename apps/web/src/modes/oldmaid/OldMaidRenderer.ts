import { Container } from 'pixi.js';
import type { OldMaidView } from '@ghostpoker/engine';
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

export class OldMaidRenderer implements TableRenderer {
  readonly root = new Container();
  private L: TableLayout = LANDSCAPE;
  private lastView: OldMaidView | null = null;
  private table: Container;
  private cards: CardLayer;
  private badges: SeatBadge[] = [];
  private pileText = makeText('', 16, 0xd8e6dd);
  private send: (a: unknown) => void;

  constructor(ctx: RendererContext) {
    this.send = ctx.send;
    this.table = drawTable(this.L);
    this.cards = new CardLayer(ctx.textures, ctx.tweener, this.pile());
    this.root.addChild(this.table, this.pileText, this.cards);
  }

  private pile(): Point {
    return { x: this.L.center.x, y: this.L.boardY };
  }

  setLayout(layout: TableLayout) {
    if (layout === this.L) return;
    this.L = layout;
    this.table.destroy({ children: true });
    this.table = drawTable(layout);
    this.root.addChildAt(this.table, 0);
    this.cards.setDefaultSpawn(this.pile());
    if (this.lastView) this.update(this.lastView);
  }

  private badgePos(v: OldMaidView, i: number): Point {
    return i === v.you ? this.L.youBadge : seatPoint(this.L, i, v.you, v.players.length, 1.02);
  }

  /** 別人手牌的中心點；輪到你抽他時拉近並放大，方便點選。 */
  private handPos(v: OldMaidView, i: number, picking: boolean): Point {
    if (i === v.you) return this.L.youCards;
    if (picking && this.L.pickAt) return this.L.pickAt;
    return lerp(this.L.center, this.badgePos(v, i), picking ? 0.5 : 0.66);
  }

  update(raw: unknown) {
    const v = raw as OldMaidView;
    this.lastView = v;
    const L = this.L;
    const PILE = this.pile();
    this.pileText.position.set(PILE.x, PILE.y + (L.pickAt ? -82 : 92)); // 直向時下方留給被抽的牌
    const n = v.players.length;
    while (this.badges.length < n) {
      const b = new SeatBadge();
      this.badges.push(b);
      this.root.addChildAt(b, 1);
    }

    const myTurn = v.phase === 'playing' && v.turn === v.you;
    const placements: CardPlacement[] = [];
    const move = v.lastMove;

    v.players.forEach((p, i) => {
      const isYou = i === v.you;
      const bp = this.badgePos(v, i);
      this.badges[i].position.set(bp.x, bp.y);
      this.badges[i].set({
        name: isYou ? `${p.name}（你）` : p.name,
        sub: p.finishedRank ? `第 ${p.finishedRank} 名脫手` : `${p.count} 張`,
        status: v.loser === i ? '👻 拿到鬼牌' : v.phase === 'playing' && v.target === i ? (v.turn === v.you ? '點一張抽走' : '被抽牌中') : '',
        active: v.phase === 'playing' && v.turn === i,
        dim: p.finishedRank !== null,
        isYou,
      });

      const picking = myTurn && v.target === i;
      const center = this.handPos(v, i, picking);
      const count = p.hand.length;

      if (isYou) {
        const gap = Math.min(52, L.handSpan / Math.max(count, 1));
        p.hand.forEach((c, k) => {
          const off = k - (count - 1) / 2;
          placements.push({
            key: `mine-${c}`,
            card: c,
            x: center.x + off * gap,
            y: center.y + Math.abs(off) * 1.6,
            rotation: off * 0.025,
            scale: L.youScale * 0.92,
            // 剛從別人那裡抽到的牌從對方位置飛過來
            spawnFrom: move && move.to === i ? this.handPos(v, move.from, false) : undefined,
          });
        });
      } else {
        const gap = picking ? Math.min(46, L.pickSpan / Math.max(count, 1)) : Math.min(16, 200 / Math.max(count, 1));
        for (let k = 0; k < count; k++) {
          const off = k - (count - 1) / 2;
          placements.push({
            key: `p${i}-${k}`,
            card: null,
            x: center.x + off * gap,
            y: center.y + Math.abs(off) * (picking ? 1.2 : 0.6),
            rotation: off * (picking ? 0.02 : 0.04),
            scale: picking ? 0.92 : L.otherScale * 0.85,
            spawnFrom: move && move.to === i ? this.handPos(v, move.from, false) : undefined,
            onClick: picking ? () => this.send({ type: 'draw', index: k }) : undefined,
          });
        }
      }
    });

    // 棄牌堆：最近丟的幾對翻面攤開，從丟牌的人那裡飛過來
    const recent = v.lastPairs.slice(-3);
    recent.forEach((pair, pi) =>
      pair.cards.forEach((c, k) =>
        placements.push({
          key: `pile-${c}`,
          card: c,
          x: PILE.x + (pi - (recent.length - 1) / 2) * (L.boardGap * 1.25) + (k - 0.5) * 30,
          y: PILE.y,
          rotation: (k - 0.5) * 0.15,
          scale: 0.8,
          spawnFrom: this.handPos(v, pair.player, false),
        }),
      ),
    );

    // 離場：被抽走的牌飛向抽牌者，其他（成對丟掉）飛向棄牌堆
    this.cards.sync(placements, (key) => {
      if (!move) return PILE;
      if (key.startsWith('mine-')) return move.from === v.you ? this.handPos(v, move.to, false) : PILE;
      if (key.startsWith(`p${move.from}-`)) return this.handPos(v, move.to, false);
      return PILE;
    });

    this.pileText.text = v.discard.length ? `棄牌堆 ${v.discard.length} 張` : '';
  }

  destroy() {
    this.cards.clear();
    this.root.destroy({ children: true });
  }
}
