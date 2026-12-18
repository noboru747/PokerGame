/** 參與一局的玩家（真人或 NPC）。 */
export interface PlayerInfo {
  id: string;
  name: string;
  isBot: boolean;
}

/** currentActor 回傳此值代表「輪到系統推進」（發下一條街、開下一手…）。 */
export const SYSTEM = '@system';

/** 不合法的操作。連線層捕捉它回報給玩家，其他錯誤視為 bug。 */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

/**
 * 一種玩法 (GameMode) 的完整規則定義。純函式、無 I/O：
 * 單機時由前端 LocalSession 驅動；線上時由後端驅動同一份程式。
 *
 *   S = 完整狀態（含所有隱藏資訊，只存在權威端）
 *   A = 玩家動作
 *   V = 給某位玩家看的視圖（已遮蔽他看不到的牌）
 *   O = 開局選項
 */
export interface GameModeDef<S, A, V, O> {
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  defaultOptions: O;

  setup(players: PlayerInfo[], options: O, seed: number): S;
  /** 輪到誰：玩家 id、SYSTEM，或 null（整局結束）。 */
  currentActor(state: S): string | null;
  apply(state: S, playerId: string, action: A): S;
  systemStep(state: S): S;
  /** 系統推進前要停多久（毫秒），讓畫面有時間演出。 */
  systemDelay(state: S): number;
  view(state: S, viewerId: string): V;
  /** NPC 只拿得到自己的視圖，不會偷看底牌。 */
  botAction(view: V, botId: string, random: () => number): A;
  /** 對這位玩家而言遊戲是否已結束（例如德州撲克輸光出局）。 */
  isFinishedFor(state: S, playerId: string): boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameMode = GameModeDef<any, any, any, any>;
