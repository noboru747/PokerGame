import { useEffect, useRef } from 'react';
import type { GameModeEntry } from '../modes/registry.ts';
import { getPixi } from './pixiApp.ts';
import { pickLayout, type TableRenderer } from './table.ts';
import { Tweener } from './tween.ts';

interface Props {
  entry: GameModeEntry;
  view: unknown;
  send: (action: unknown) => void;
}

/** React 與 Pixi 的邊界：React 只負責把最新 view 交給渲染器，畫面細節都在 Pixi 內。 */
export function PixiStage({ entry, view, send }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<TableRenderer | null>(null);
  const viewRef = useRef(view);
  const sendRef = useRef(send);
  viewRef.current = view;
  sendRef.current = send;

  useEffect(() => {
    const host = hostRef.current!;
    let cleanup: (() => void) | null = null;
    let cancelled = false;

    getPixi().then(({ app, textures }) => {
      if (cancelled) return;
      app.resizeTo = host;
      host.appendChild(app.canvas);

      const tweener = new Tweener(app.ticker);
      const renderer = entry.createRenderer({ textures, tweener, send: (a) => sendRef.current(a) });
      rendererRef.current = renderer;
      app.stage.addChild(renderer.root);

      // 依容器長寬比挑橫 / 直版面，再把邏輯座標等比縮放置中
      const fit = () => {
        const { width, height } = app.screen;
        const L = pickLayout(width, height);
        renderer.setLayout(L);
        const s = Math.min(width / L.w, height / L.h);
        renderer.root.scale.set(s);
        renderer.root.position.set((width - L.w * s) / 2, (height - L.h * s) / 2);
      };
      app.renderer.on('resize', fit);
      // resizeTo 只聽 window resize；操作面板展開收合也會改變容器大小，所以直接觀察容器
      const observer = new ResizeObserver(() => app.resize());
      observer.observe(host);
      app.resize();
      fit();
      renderer.update(viewRef.current);

      cleanup = () => {
        observer.disconnect();
        app.renderer.off('resize', fit);
        tweener.destroy();
        renderer.destroy();
        rendererRef.current = null;
        if (app.canvas.parentElement === host) host.removeChild(app.canvas);
      };
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [entry]);

  useEffect(() => {
    rendererRef.current?.update(view);
  }, [view]);

  return <div className="stage" ref={hostRef} />;
}
