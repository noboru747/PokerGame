import { LocalSession } from './LocalSession.ts';
import type { ConnectionId, ConnectionMode } from './session.ts';

export const CONNECTION_MODES: Record<ConnectionId, ConnectionMode> = {
  local: {
    id: 'local',
    name: '單機 vs AI',
    description: '和 NPC 對戰，規則在瀏覽器內執行，不需要網路。',
    available: true,
    createSession: (setup) => new LocalSession(setup),
  },
  online: {
    id: 'online',
    name: '線上對戰',
    description: '開房間和真人對戰：Supabase Realtime 同步、Edge Function 當裁判。',
    available: false,
    createSession: () => {
      throw new Error('線上對戰尚未開放');
    },
  },
};
