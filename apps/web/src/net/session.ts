import type { AnyGameMode, PlayerInfo } from '@ghostpoker/engine';

/**
 * 畫面端唯一接觸的介面。不管背後是本機 bot 還是線上伺服器，
 * React / Pixi 只拿 view、送 action。
 */
export interface GameSession<V = unknown, A = unknown> {
  getView(): V;
  subscribe(listener: (view: V) => void): () => void;
  /** 回傳錯誤訊息（不合法的動作），成功回傳 null。 */
  send(action: A): Promise<string | null>;
  dispose(): void;
}

export interface SessionSetup {
  mode: AnyGameMode;
  players: PlayerInfo[];
  /** 這台裝置上的真人玩家 */
  localPlayerId: string;
  options: unknown;
}

export type ConnectionId = 'local' | 'online';

/** 連線方式。和 GameMode 正交，大廳把兩者組合成一局。 */
export interface ConnectionMode {
  id: ConnectionId;
  name: string;
  description: string;
  available: boolean;
  createSession(setup: SessionSetup): GameSession;
}
