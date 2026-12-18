import { Assets, Container, Graphics, Rectangle, Text, Texture, type Renderer } from 'pixi.js';
import { isJoker, makeDeck, suitOf, suitSymbol, type CardCode } from '@ghostpoker/engine';
import { ART } from '../content/art.ts';

export const CARD_W = 84;
export const CARD_H = 118;
const R = 9;
const PAD = 2;

const RED = 0xc62f3a;
const BLACK = 0x1c1f26;

/**
 * 牌面材質庫。預設用程式繪製；content/art.ts 有填圖片路徑（ComfyUI 產出）時改用圖片。
 * key: 牌碼，或 'back'
 */
export class CardTextures {
  private map = new Map<string, Texture>();

  static async create(renderer: Renderer): Promise<CardTextures> {
    const lib = new CardTextures();
    // 整副牌烘焙到同一張 atlas：所有牌共用一個 texture source，整桌牌一次 draw call
    const keys = [...makeDeck({ jokers: 1 }), 'back'];
    const cols = 9;
    const cellW = CARD_W + PAD * 2;
    const cellH = CARD_H + PAD * 2;
    const sheet = new Container();
    keys.forEach((key, i) => {
      const card = key === 'back' ? drawBack() : drawFace(key);
      card.position.set((i % cols) * cellW + PAD, Math.floor(i / cols) * cellH + PAD);
      sheet.addChild(card);
    });
    const rows = Math.ceil(keys.length / cols);
    const atlas = renderer.generateTexture({
      target: sheet,
      frame: new Rectangle(0, 0, cols * cellW, rows * cellH),
      resolution: 2,
      antialias: true,
    });
    sheet.destroy({ children: true });
    keys.forEach((key, i) => {
      const frame = new Rectangle((i % cols) * cellW + PAD, Math.floor(i / cols) * cellH + PAD, CARD_W, CARD_H);
      lib.map.set(key, new Texture({ source: atlas.source, frame }));
    });

    // 生成素材覆蓋預設繪製
    const overrides = Object.entries({ back: ART.cardBack, JK: ART.joker }).filter(([, url]) => url);
    await Promise.all(
      overrides.map(async ([key, url]) => {
        try {
          lib.map.set(key, await Assets.load<Texture>(url!));
        } catch {
          console.warn(`素材載入失敗，改用預設繪製：${url}`);
        }
      }),
    );
    return lib;
  }

  get(card: CardCode | null): Texture {
    return this.map.get(card ?? 'back')!;
  }
}

function label(text: string, size: number, color: number, weight: 'bold' | 'normal' = 'bold') {
  const t = new Text({ text, style: { fontFamily: 'Georgia, "Noto Serif TC", serif', fontSize: size, fill: color, fontWeight: weight } });
  t.anchor.set(0.5);
  return t;
}

function drawFace(code: CardCode): Container {
  const c = new Container();
  const bg = new Graphics().roundRect(0, 0, CARD_W, CARD_H, R).fill(0xfbf8f1).stroke({ width: 1.5, color: 0xbdb6a6 });
  c.addChild(bg);

  if (isJoker(code)) {
    c.addChild(new Graphics().roundRect(5, 5, CARD_W - 10, CARD_H - 10, R - 3).fill(0x3b1f5c));
    const ghost = label('👻', 40, 0xffffff, 'normal');
    ghost.position.set(CARD_W / 2, CARD_H / 2 - 6);
    const t = label('JOKER', 13, 0xf5d76e);
    t.position.set(CARD_W / 2, CARD_H - 18);
    c.addChild(ghost, t);
    return c;
  }

  const suit = suitOf(code)!;
  const color = suit === 'H' || suit === 'D' ? RED : BLACK;
  const rank = code[0] === 'T' ? '10' : code[0];
  const sym = suitSymbol(suit);

  const tl = label(rank, 22, color);
  tl.position.set(15, 17);
  const ts = label(sym, 16, color);
  ts.position.set(15, 37);
  const br = label(rank, 22, color);
  br.position.set(CARD_W - 15, CARD_H - 17);
  br.rotation = Math.PI;
  const bs = label(sym, 16, color);
  bs.position.set(CARD_W - 15, CARD_H - 37);
  bs.rotation = Math.PI;
  const center = label(sym, 46, color);
  center.position.set(CARD_W / 2, CARD_H / 2 + 2);
  c.addChild(tl, ts, br, bs, center);
  return c;
}

function drawBack(): Container {
  const c = new Container();
  const g = new Graphics()
    .roundRect(0, 0, CARD_W, CARD_H, R)
    .fill(0xfbf8f1)
    .roundRect(5, 5, CARD_W - 10, CARD_H - 10, R - 3)
    .fill(0x7a1f2b);
  // 點陣花紋
  for (let row = 0, y = 13; y < CARD_H - 8; row++, y += 8)
    for (let x = 13 + (row % 2) * 4; x < CARD_W - 8; x += 8) g.circle(x, y, 1.3).fill(0xa13a47);
  g.roundRect(5, 5, CARD_W - 10, CARD_H - 10, R - 3).stroke({ width: 2, color: 0xd9a441 });
  c.addChild(g);
  const mark = label('👻', 26, 0xffffff, 'normal');
  mark.position.set(CARD_W / 2, CARD_H / 2);
  mark.alpha = 0.85;
  c.addChild(mark);
  return c;
}
