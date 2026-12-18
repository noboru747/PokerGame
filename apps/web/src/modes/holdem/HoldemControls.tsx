import { useEffect, useState } from 'react';
import type { HoldemAction, HoldemView } from '@ghostpoker/engine';
import type { ControlsProps } from '../registry.ts';

const STREET: Record<HoldemView['street'], string> = { preflop: '翻牌前', flop: '翻牌', turn: '轉牌', river: '河牌', showdown: '攤牌' };

export function HoldemControls({ view, send }: ControlsProps) {
  const v = view as HoldemView;
  const legal = v.legal;
  const [raiseTo, setRaiseTo] = useState(0);
  // 手機上加注面板預設收起，讓牌桌保有高度
  const [raiseOpen, setRaiseOpen] = useState(false);

  useEffect(() => {
    if (legal) setRaiseTo(legal.minRaiseTo);
    else setRaiseOpen(false);
  }, [legal?.minRaiseTo, legal?.maxRaiseTo, v.toAct, v.street, v.handNo]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = (a: HoldemAction) => send(a);
  const me = v.seats[v.you];

  let status: string;
  if (v.phase === 'gameOver') status = me.out ? '你輸光了籌碼' : '你贏下整場！';
  else if (me.out) status = '你出局了';
  else if (legal) status = '輪到你了';
  else if (v.phase === 'betting') status = `等待 ${v.seats[v.toAct].name}…`;
  else if (v.phase === 'handOver') status = '本手結束，準備下一手…';
  else status = '發牌中…';

  const potFraction = (f: number) => Math.min(legal!.maxRaiseTo, Math.max(legal!.minRaiseTo, v.currentBet + Math.floor((v.pot + legal!.callAmount) * f)));

  return (
    <div className="controls">
      <div className="status">
        <span className="tag">第 {v.handNo} 手 · {STREET[v.street]}</span>
        <strong>{status}</strong>
      </div>

      {legal && (
        <>
          <div className="btn-row act-row">
            <button className="btn danger" onClick={() => act({ type: 'fold' })}>棄牌</button>
            {legal.canCheck ? (
              <button className="btn" onClick={() => act({ type: 'check' })}>過牌</button>
            ) : (
              <button className="btn" onClick={() => act({ type: 'call' })}>
                {legal.callAmount >= me.chips ? `全下 ${legal.callAmount}` : `跟注 ${legal.callAmount}`}
              </button>
            )}
            {legal.canRaise && (
              <button className="btn primary raise-toggle" onClick={() => setRaiseOpen((o) => !o)}>
                {raiseOpen ? '收起' : '加注…'}
              </button>
            )}
          </div>
          {legal.canRaise && (
            <div className={`raise ${raiseOpen ? 'open' : ''}`}>
              <div className="btn-row small">
                <button onClick={() => setRaiseTo(legal.minRaiseTo)}>最小</button>
                <button onClick={() => setRaiseTo(potFraction(0.5))}>½ 池</button>
                <button onClick={() => setRaiseTo(potFraction(1))}>1 池</button>
                <button onClick={() => setRaiseTo(legal.maxRaiseTo)}>全下</button>
              </div>
              <input
                type="range"
                min={legal.minRaiseTo}
                max={legal.maxRaiseTo}
                step={1}
                value={raiseTo}
                onChange={(e) => setRaiseTo(Number(e.target.value))}
              />
              <button className="btn primary" onClick={() => act({ type: 'raise', to: raiseTo })}>
                {raiseTo >= legal.maxRaiseTo ? `全下 ${raiseTo}` : v.currentBet === 0 ? `下注 ${raiseTo}` : `加注到 ${raiseTo}`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
