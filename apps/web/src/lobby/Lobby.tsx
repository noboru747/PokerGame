import { useState } from 'react';
import { CONNECTION_MODES } from '../net/connections.ts';
import type { ConnectionId } from '../net/session.ts';
import { GAME_MODE_ENTRIES, type GameModeEntry } from '../modes/registry.ts';

export interface LobbyChoice {
  entry: GameModeEntry;
  connection: ConnectionId;
  playerCount: number;
  playerName: string;
}

/** 大廳：GameMode × 連線方式 兩軸獨立選，組合成一局。 */
export function Lobby({ onStart }: { onStart: (c: LobbyChoice) => void }) {
  const [modeId, setModeId] = useState(GAME_MODE_ENTRIES[0].def.id);
  const [connection, setConnection] = useState<ConnectionId>('local');
  const [playerName, setPlayerName] = useState('玩家');
  const entry = GAME_MODE_ENTRIES.find((e) => e.def.id === modeId)!;
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(GAME_MODE_ENTRIES.map((e) => [e.def.id, e.defaultPlayers])),
  );
  const playerCount = counts[modeId];
  const conn = CONNECTION_MODES[connection];
  const supported = entry.connections.includes(connection);
  const canStart = supported && conn.available && playerName.trim().length > 0;

  return (
    <div className="lobby">
      <header className="lobby-head">
        <h1>
          Ghost Poker <span>鬼牌撲克</span>
        </h1>
        <p>選一種玩法，再選一種連線方式。</p>
      </header>

      <section>
        <h2>1. 玩法 GameMode</h2>
        <div className="mode-grid">
          {GAME_MODE_ENTRIES.map((e) => (
            <button key={e.def.id} className={`mode-card ${e.def.id === modeId ? 'selected' : ''}`} onClick={() => setModeId(e.def.id)}>
              <span className="mode-icon">{e.icon}</span>
              <span className="mode-name">{e.def.name}</span>
              <span className="mode-tagline">{e.tagline}</span>
              <span className="mode-desc">{e.def.description}</span>
              <span className="mode-meta">
                {e.def.minPlayers}–{e.def.maxPlayers} 人
              </span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>2. 連線方式 Connection</h2>
        <div className="conn-row">
          {Object.values(CONNECTION_MODES).map((c) => (
            <button
              key={c.id}
              className={`conn-card ${c.id === connection ? 'selected' : ''}`}
              disabled={!c.available}
              onClick={() => setConnection(c.id)}
            >
              <span className="mode-name">
                {c.name}
                {!c.available && <em>規劃中</em>}
              </span>
              <span className="mode-desc">{c.description}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>3. 設定</h2>
        <div className="settings">
          <label>
            你的名字
            <input value={playerName} maxLength={8} onChange={(e) => setPlayerName(e.target.value)} />
          </label>
          <label>
            人數：{playerCount}
            <input
              type="range"
              min={entry.def.minPlayers}
              max={entry.def.maxPlayers}
              value={playerCount}
              onChange={(e) => setCounts({ ...counts, [modeId]: Number(e.target.value) })}
            />
          </label>
        </div>
      </section>

      <footer className="lobby-foot">
        <span className="combo">
          {entry.def.name} × {conn.name}
          {!supported && '（此玩法不支援這種連線）'}
        </span>
        <button className="btn primary big" disabled={!canStart} onClick={() => onStart({ entry, connection, playerCount, playerName: playerName.trim() })}>
          開始遊戲
        </button>
      </footer>
    </div>
  );
}
