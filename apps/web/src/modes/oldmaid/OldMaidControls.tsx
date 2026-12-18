import type { OldMaidView } from '@ghostpoker/engine';
import type { ControlsProps } from '../registry.ts';

export function OldMaidControls({ view }: ControlsProps) {
  const v = view as OldMaidView;
  const name = (i: number) => (i === v.you ? '你' : v.players[i].name);

  let status: string;
  if (v.phase === 'discarding') status = '發牌完成，正在丟出成對的牌…';
  else if (v.phase === 'gameOver') status = v.loser === v.you ? '👻 鬼牌在你手上，你輸了！' : `${name(v.loser!)} 拿著鬼牌輸了，你過關！`;
  else if (v.turn === v.you) status = `輪到你：點 ${name(v.target)} 的一張牌抽走`;
  else status = `${name(v.turn)} 正在抽 ${name(v.target)} 的牌…`;

  const ranking = v.players
    .map((p, i) => ({ ...p, i }))
    .filter((p) => p.finishedRank !== null)
    .sort((a, b) => a.finishedRank! - b.finishedRank!);

  return (
    <div className="controls">
      <div className="status">
        <span className="tag">棄牌堆 {v.discard.length} 張</span>
        <strong>{status}</strong>
      </div>
      {ranking.length > 0 && (
        <ol className="ranking">
          {ranking.map((p) => (
            <li key={p.id}>{name(p.i)}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
