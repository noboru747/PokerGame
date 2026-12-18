import type { ComponentType } from 'react';
import { holdemMode, oldMaidMode, type AnyGameMode } from '@ghostpoker/engine';
import type { ConnectionId } from '../net/session.ts';
import type { RendererContext, TableRenderer } from '../pixi/table.ts';
import { HoldemControls } from './holdem/HoldemControls.tsx';
import { HoldemRenderer } from './holdem/HoldemRenderer.ts';
import { OldMaidControls } from './oldmaid/OldMaidControls.tsx';
import { OldMaidRenderer } from './oldmaid/OldMaidRenderer.ts';

export interface ControlsProps {
  view: unknown;
  send: (action: unknown) => void;
}

/**
 * 大廳裡的一個 GameMode：engine 的規則 + 這個前端的畫面（Pixi 渲染器 + React 操作面板）。
 * 新玩法 = engine 加一個 GameModeDef + 這裡登記一筆。
 */
export interface GameModeEntry {
  def: AnyGameMode;
  tagline: string;
  icon: string;
  /** 這個玩法支援哪些連線方式 */
  connections: ConnectionId[];
  defaultPlayers: number;
  createRenderer: (ctx: RendererContext) => TableRenderer;
  Controls: ComponentType<ControlsProps>;
}

export const GAME_MODE_ENTRIES: GameModeEntry[] = [
  {
    def: holdemMode,
    tagline: '下注、詐唬、攤牌',
    icon: '♠',
    connections: ['local', 'online'],
    defaultPlayers: 4,
    createRenderer: (ctx) => new HoldemRenderer(ctx),
    Controls: HoldemControls,
  },
  {
    def: oldMaidMode,
    tagline: '別讓鬼牌留在手上',
    icon: '👻',
    connections: ['local', 'online'],
    defaultPlayers: 4,
    createRenderer: (ctx) => new OldMaidRenderer(ctx),
    Controls: OldMaidControls,
  },
];

/** NPC 名單；之後換成 Ollama 生成的角色設定與台詞。 */
export const NPC_NAMES = ['阿傑', '小美', '老K', '莎拉', '鬼哥'];
