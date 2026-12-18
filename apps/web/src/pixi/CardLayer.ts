import { Container, Sprite } from 'pixi.js';
import type { CardCode } from '@ghostpoker/engine';
import type { CardTextures } from './cardTextures.ts';
import type { Tweener } from './tween.ts';

export interface Point {
  x: number;
  y: number;
}

/** 渲染器每次更新時描述「每張牌應該在哪」，CardLayer 負責把現況補間過去。 */
export interface CardPlacement {
  /** 穩定識別，同 key 視為同一張牌（移動），新 key 會從 spawnFrom 飛進來 */
  key: string;
  /** null = 牌背 */
  card: CardCode | null;
  x: number;
  y: number;
  rotation?: number;
  scale?: number;
  spawnFrom?: Point;
  dim?: boolean;
  onClick?: () => void;
}

class CardSprite extends Container {
  face: CardCode | null;
  readonly sprite: Sprite;
  onClick?: () => void;
  leaving = false;

  constructor(textures: CardTextures, face: CardCode | null) {
    super();
    this.face = face;
    this.sprite = new Sprite(textures.get(face));
    this.sprite.anchor.set(0.5);
    this.addChild(this.sprite);
    this.on('pointertap', () => this.onClick?.());
    this.on('pointerover', () => this.onClick && (this.sprite.y = -14));
    this.on('pointerout', () => (this.sprite.y = 0));
  }
}

export class CardLayer extends Container {
  private sprites = new Map<string, CardSprite>();
  private textures: CardTextures;
  private tw: Tweener;
  private defaultSpawn: Point;

  constructor(textures: CardTextures, tweener: Tweener, defaultSpawn: Point) {
    super();
    this.textures = textures;
    this.tw = tweener;
    this.defaultSpawn = defaultSpawn;
    this.sortableChildren = true;
  }

  setDefaultSpawn(p: Point) {
    this.defaultSpawn = p;
  }

  sync(placements: CardPlacement[], exitTo: (key: string) => Point = () => this.defaultSpawn) {
    const seen = new Set<string>();
    let spawned = 0;

    placements.forEach((p, i) => {
      seen.add(p.key);
      const scale = p.scale ?? 1;
      let cs = this.sprites.get(p.key);

      if (!cs) {
        cs = new CardSprite(this.textures, p.card);
        const from = p.spawnFrom ?? this.defaultSpawn;
        cs.position.set(from.x, from.y);
        cs.scale.set(scale * 0.8);
        cs.alpha = 0;
        this.addChild(cs);
        this.sprites.set(p.key, cs);
        const delay = Math.min(spawned++ * 45, 1200);
        this.tw.to(cs, { alpha: 1 }, 200, { delay });
        this.tw.to(cs, { x: p.x, y: p.y, rotation: p.rotation ?? 0 }, 450, { delay });
        this.tw.to(cs.scale, { x: scale, y: scale }, 450, { delay });
      } else {
        if (cs.face !== p.card) this.flip(cs, p.card);
        this.tw.to(cs, { x: p.x, y: p.y, rotation: p.rotation ?? 0 }, 380);
        this.tw.to(cs.scale, { x: scale, y: scale }, 380);
      }

      cs.zIndex = i;
      cs.sprite.tint = p.dim ? 0x8a8a8a : 0xffffff;
      cs.onClick = p.onClick;
      cs.eventMode = p.onClick ? 'static' : 'none';
      cs.cursor = p.onClick ? 'pointer' : 'default';
      if (!p.onClick) cs.sprite.y = 0;
    });

    for (const [key, cs] of this.sprites) {
      if (seen.has(key)) continue;
      this.sprites.delete(key);
      cs.leaving = true;
      cs.eventMode = 'none';
      cs.zIndex = 1000;
      const to = exitTo(key);
      this.tw.to(cs, { x: to.x, y: to.y }, 450);
      this.tw.to(cs, { alpha: 0 }, 250, { delay: 300, onComplete: () => this.drop(cs) });
    }
  }

  private flip(cs: CardSprite, face: CardCode | null) {
    cs.face = face;
    this.tw.to(cs.sprite.scale, { x: 0 }, 140, {
      onComplete: () => {
        cs.sprite.texture = this.textures.get(face);
        this.tw.to(cs.sprite.scale, { x: 1 }, 140);
      },
    });
  }

  private drop(cs: CardSprite) {
    this.tw.kill(cs);
    this.tw.kill(cs.scale);
    this.tw.kill(cs.sprite.scale);
    cs.destroy();
  }

  clear() {
    for (const cs of this.sprites.values()) this.drop(cs);
    this.sprites.clear();
  }
}
