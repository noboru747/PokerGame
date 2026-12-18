import { Assets, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { ART } from '../content/art.ts';
import type { CardTextures } from './cardTextures.ts';
import type { Point } from './CardLayer.ts';
import type { Tweener } from './tween.ts';

/**
 * 牌桌版面。PixiStage 依容器長寬比挑一套，等比縮放到容器大小；
 * 渲染器只用版面裡的座標，不寫死數字。
 */
export interface TableLayout {
  name: 'landscape' | 'portrait';
  w: number;
  h: number;
  center: Point;
  rx: number;
  ry: number;
  /** 公牌 / 棄牌堆的中心 y */
  boardY: number;
  boardGap: number;
  boardScale: number;
  youBadge: Point;
  youCards: Point;
  youScale: number;
  otherScale: number;
  /** 自己手牌扇形的最大寬度 */
  handSpan: number;
  /** 抽牌時對手手牌攤開的最大寬度 */
  pickSpan: number;
  /** 對手座位分佈的弧度範圍；null = 全桌平均 */
  arc: [number, number] | null;
  /** 抽牌時被抽的手牌攤開的位置；null = 從該座位往桌心拉近 */
  pickAt: Point | null;
}

export const LANDSCAPE: TableLayout = {
  name: 'landscape',
  w: 1280,
  h: 720,
  center: { x: 640, y: 330 },
  rx: 500,
  ry: 235,
  boardY: 330,
  boardGap: 92,
  boardScale: 1,
  youBadge: { x: 640, y: 650 },
  youCards: { x: 640, y: 530 },
  youScale: 1.15,
  otherScale: 0.72,
  handSpan: 760,
  pickSpan: 560,
  arc: null,
  pickAt: null,
};

/** 手機直拿：對手全排在上半弧，公牌下移，讓出兩側空間。 */
export const PORTRAIT: TableLayout = {
  name: 'portrait',
  w: 540,
  h: 960,
  center: { x: 270, y: 400 },
  rx: 235,
  ry: 310,
  boardY: 470,
  boardGap: 86,
  boardScale: 0.92,
  youBadge: { x: 270, y: 885 },
  youCards: { x: 270, y: 765 },
  youScale: 1.35,
  otherScale: 0.62,
  handSpan: 470,
  pickSpan: 450,
  arc: [Math.PI + 0.35, 2 * Math.PI - 0.35],
  pickAt: { x: 270, y: 625 },
};

/** 挑縮放後畫面最大的那套版面。 */
export function pickLayout(width: number, height: number): TableLayout {
  const fit = (L: TableLayout) => Math.min(width / L.w, height / L.h);
  return fit(PORTRAIT) > fit(LANDSCAPE) ? PORTRAIT : LANDSCAPE;
}

export interface RendererContext {
  textures: CardTextures;
  tweener: Tweener;
  send: (action: unknown) => void;
}

/** 每種玩法一個渲染器：吃 view，把畫面同步過去。 */
export interface TableRenderer {
  readonly root: Container;
  /** 換版面（橫 / 直），會用最後一次的 view 重新排位 */
  setLayout(layout: TableLayout): void;
  update(view: unknown): void;
  destroy(): void;
}

/** 座位繞桌一圈，本機玩家固定在正下方。 */
export function seatPoint(L: TableLayout, seat: number, you: number, n: number, radius = 1): Point {
  const rel = (seat - you + n) % n;
  let angle: number;
  if (rel === 0) angle = Math.PI / 2;
  else if (L.arc) {
    const [a, b] = L.arc;
    angle = n === 2 ? (a + b) / 2 : a + ((b - a) * (rel - 1)) / (n - 2);
  } else angle = Math.PI / 2 + (rel * 2 * Math.PI) / n;
  const x = L.center.x + Math.cos(angle) * L.rx * radius;
  return { x: Math.min(L.w - 90, Math.max(90, x)), y: L.center.y + Math.sin(angle) * L.ry * radius };
}

export function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function drawTable(L: TableLayout): Container {
  const { center: C, rx: RX, ry: RY } = L;
  const c = new Container();
  const g = new Graphics()
    .ellipse(C.x, C.y + 8, RX + 40, RY + 40)
    .fill(0x3a2414)
    .ellipse(C.x, C.y, RX + 34, RY + 34)
    .fill(0x5b3a1f)
    .ellipse(C.x, C.y, RX + 10, RY + 10)
    .fill(0x0f5c3f)
    .ellipse(C.x, C.y, RX - 40, RY - 40)
    .stroke({ width: 2, color: 0x2f8a63, alpha: 0.6 });
  c.addChild(g);

  if (ART.tableFelt) {
    Assets.load<Texture>(ART.tableFelt)
      .then((tex) => {
        if (c.destroyed) return;
        const felt = new Sprite(tex);
        felt.anchor.set(0.5);
        felt.position.set(C.x, C.y);
        felt.width = (RX + 10) * 2;
        felt.height = (RY + 10) * 2;
        felt.mask = new Graphics().ellipse(C.x, C.y, RX + 10, RY + 10).fill(0xffffff);
        c.addChild(felt.mask as Graphics, felt);
      })
      .catch(() => console.warn('桌布素材載入失敗'));
  }
  return c;
}

export function makeText(text: string, size: number, color = 0xf3efe4, weight: 'bold' | 'normal' = 'normal') {
  const t = new Text({
    text,
    style: { fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif', fontSize: size, fill: color, fontWeight: weight },
  });
  t.anchor.set(0.5);
  return t;
}

/** 座位名牌：名字、籌碼/張數、狀態，輪到時亮金框。 */
export class SeatBadge extends Container {
  private bg = new Graphics();
  private nameText = makeText('', 17, 0xffffff, 'bold');
  private subText = makeText('', 14, 0xf5d76e);
  private statusText = makeText('', 13, 0xd8e6dd);

  constructor() {
    super();
    this.nameText.y = -14;
    this.subText.y = 6;
    this.statusText.y = 42;
    this.addChild(this.bg, this.nameText, this.subText, this.statusText);
  }

  set(o: { name: string; sub: string; status?: string; active?: boolean; dim?: boolean; isYou?: boolean }) {
    this.nameText.text = o.name;
    this.subText.text = o.sub;
    this.statusText.text = o.status ?? '';
    const w = 168;
    const h = 52;
    this.bg
      .clear()
      .roundRect(-w / 2, -h / 2, w, h, 12)
      .fill({ color: o.isYou ? 0x1d3557 : 0x14171f, alpha: 0.9 })
      .stroke({ width: o.active ? 3 : 1.5, color: o.active ? 0xf5c542 : 0x4b5563 });
    if (o.status) {
      const sw = Math.max(60, this.statusText.width + 18);
      this.bg.roundRect(-sw / 2, 31, sw, 22, 11).fill({ color: 0x000000, alpha: 0.55 });
    }
    this.alpha = o.dim ? 0.45 : 1;
  }
}
