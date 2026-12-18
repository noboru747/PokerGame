import { Application } from 'pixi.js';
import { CardTextures } from './cardTextures.ts';

export interface PixiRuntime {
  app: Application;
  textures: CardTextures;
}

let runtime: Promise<PixiRuntime> | null = null;

/**
 * 整個網頁只建一個 Pixi Application 與一份牌面 atlas，切換玩法時只換渲染器。
 * Pixi v8 在同頁建立/銷毀多個 Application 會弄壞共用的渲染資源（React StrictMode 的雙重掛載就會踩到）。
 */
export function getPixi(): Promise<PixiRuntime> {
  runtime ??= (async () => {
    const app = new Application();
    await app.init({
      backgroundAlpha: 0,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    const textures = await CardTextures.create(app.renderer);
    return { app, textures };
  })();
  return runtime;
}
