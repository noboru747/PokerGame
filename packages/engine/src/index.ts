export * from './core/cards.ts';
export * from './core/rng.ts';
export * from './core/types.ts';
export * from './modes/holdem/index.ts';
export * from './modes/oldmaid/index.ts';

import type { AnyGameMode } from './core/types.ts';
import { holdemMode } from './modes/holdem/index.ts';
import { oldMaidMode } from './modes/oldmaid/index.ts';

/** 所有玩法。前端大廳與後端都從這裡查 GameMode。 */
export const GAME_MODES: Record<string, AnyGameMode> = {
  [holdemMode.id]: holdemMode,
  [oldMaidMode.id]: oldMaidMode,
};
