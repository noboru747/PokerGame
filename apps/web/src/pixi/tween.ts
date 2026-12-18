import type { Ticker } from 'pixi.js';

export type Ease = (t: number) => number;
export const easeOutCubic: Ease = (t) => 1 - (1 - t) ** 3;
export const easeInOutQuad: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

type Target = Record<string, any>;

interface Tween {
  obj: Target;
  to: Record<string, number>;
  from: Record<string, number> | null;
  duration: number;
  elapsed: number;
  delay: number;
  ease: Ease;
  onComplete?: () => void;
}

export interface TweenOptions {
  delay?: number;
  ease?: Ease;
  onComplete?: () => void;
}

/** 極簡補間：掛在 Pixi ticker 上，同一物件同一屬性的新補間會取代舊的。 */
export class Tweener {
  private tweens: Tween[] = [];
  private ticker: Ticker;

  constructor(ticker: Ticker) {
    this.ticker = ticker;
    ticker.add(this.update);
  }

  to(obj: Target, props: Record<string, number>, duration = 350, opts: TweenOptions = {}) {
    for (const t of this.tweens) {
      if (t.obj !== obj) continue;
      for (const k of Object.keys(props)) delete t.to[k];
    }
    this.tweens.push({
      obj,
      to: { ...props },
      from: null,
      duration,
      elapsed: 0,
      delay: opts.delay ?? 0,
      ease: opts.ease ?? easeOutCubic,
      onComplete: opts.onComplete,
    });
  }

  kill(obj: Target) {
    this.tweens = this.tweens.filter((t) => t.obj !== obj);
  }

  destroy() {
    this.ticker.remove(this.update);
    this.tweens = [];
  }

  private update = (ticker: Ticker) => {
    const dt = ticker.deltaMS;
    const done: Tween[] = [];
    for (const t of this.tweens) {
      if (t.delay > 0) {
        t.delay -= dt;
        continue;
      }
      if (!t.from) t.from = Object.fromEntries(Object.keys(t.to).map((k) => [k, t.obj[k] as number]));
      t.elapsed += dt;
      const p = Math.min(1, t.elapsed / t.duration);
      const e = t.ease(p);
      for (const k of Object.keys(t.to)) t.obj[k] = t.from[k] + (t.to[k] - t.from[k]) * e;
      if (p >= 1) done.push(t);
    }
    if (done.length) {
      this.tweens = this.tweens.filter((t) => !done.includes(t));
      for (const t of done) t.onComplete?.();
    }
  };
}
