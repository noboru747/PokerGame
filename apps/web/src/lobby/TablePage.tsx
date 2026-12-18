import { useCallback, useEffect, useRef, useState } from 'react';
import { CONNECTION_MODES } from '../net/connections.ts';
import type { GameSession, SessionSetup } from '../net/session.ts';
import { NPC_NAMES } from '../modes/registry.ts';
import { PixiStage } from '../pixi/PixiStage.tsx';
import type { LobbyChoice } from './Lobby.tsx';

function buildSetup(choice: LobbyChoice): SessionSetup {
  const players = [
    { id: 'me', name: choice.playerName, isBot: false },
    ...NPC_NAMES.slice(0, choice.playerCount - 1).map((name, i) => ({ id: `npc${i}`, name, isBot: true })),
  ];
  return { mode: choice.entry.def, players, localPlayerId: 'me', options: choice.entry.def.defaultOptions };
}

export function TablePage({ choice, onExit }: { choice: LobbyChoice; onExit: () => void }) {
  const [round, setRound] = useState(0);
  const [view, setView] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const sessionRef = useRef<GameSession | null>(null);
  const conn = CONNECTION_MODES[choice.connection];

  useEffect(() => {
    const session = conn.createSession(buildSetup(choice));
    sessionRef.current = session;
    setView(session.getView());
    setError(null);
    const unsubscribe = session.subscribe(setView);
    return () => {
      unsubscribe();
      session.dispose();
    };
  }, [choice, conn, round]);

  const send = useCallback(async (action: unknown) => {
    const err = await sessionRef.current?.send(action);
    setError(err ?? null);
  }, []);

  const { entry } = choice;
  const Controls = entry.Controls;
  const log = (view as { log?: string[] } | null)?.log ?? [];

  return (
    <div className="table-page">
      <header className="table-head">
        <button className="btn ghost" onClick={onExit} aria-label="回大廳">←<span className="hide-sm"> 大廳</span></button>
        <h1>
          {entry.icon} {entry.def.name} <small className="hide-sm">× {conn.name}</small>
        </h1>
        <button className="btn ghost" onClick={() => setRound((r) => r + 1)}>重開</button>
      </header>
      <main className="table-main">
        {view !== null && <PixiStage key={round} entry={entry} view={view} send={send} />}
        <aside className="side">
          {view !== null && <Controls view={view} send={send} />}
          {error && <div className="error">{error}</div>}
          <button className="log-toggle" onClick={() => setShowLog((s) => !s)}>
            {showLog ? '收起紀錄 ▲' : '牌局紀錄 ▼'}
          </button>
          <div className={`log ${showLog ? 'open' : ''}`}>
            {[...log].reverse().map((line, i) => (
              <div key={log.length - i}>{line}</div>
            ))}
          </div>
        </aside>
      </main>
    </div>
  );
}
