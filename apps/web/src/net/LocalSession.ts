import { RuleError, SYSTEM, type AnyGameMode } from '@ghostpoker/engine';
import type { GameSession, SessionSetup } from './session.ts';

/** 單機：權威 state 放在瀏覽器裡，NPC 與系統推進都用計時器驅動。 */
export class LocalSession implements GameSession {
  private mode: AnyGameMode;
  private me: string;
  private state: unknown;
  private listeners = new Set<(view: unknown) => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor(setup: SessionSetup) {
    this.mode = setup.mode;
    this.me = setup.localPlayerId;
    const seed = (Math.random() * 2 ** 32) >>> 0;
    this.state = this.mode.setup(setup.players, setup.options, seed);
    this.schedule();
  }

  getView() {
    return this.mode.view(this.state, this.me);
  }

  subscribe(listener: (view: unknown) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async send(action: unknown): Promise<string | null> {
    try {
      this.state = this.mode.apply(this.state, this.me, action);
    } catch (e) {
      if (e instanceof RuleError) return e.message;
      throw e;
    }
    this.emit();
    this.schedule();
    return null;
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }

  private emit() {
    const view = this.getView();
    for (const l of this.listeners) l(view);
  }

  private schedule() {
    clearTimeout(this.timer);
    if (this.disposed || this.mode.isFinishedFor(this.state, this.me)) return;
    const actor = this.mode.currentActor(this.state);
    if (actor === null || actor === this.me) return;

    const delay = actor === SYSTEM ? this.mode.systemDelay(this.state) : 700 + Math.random() * 700;
    this.timer = setTimeout(() => {
      if (actor === SYSTEM) {
        this.state = this.mode.systemStep(this.state);
      } else {
        const action = this.mode.botAction(this.mode.view(this.state, actor), actor, Math.random);
        this.state = this.mode.apply(this.state, actor, action);
      }
      this.emit();
      this.schedule();
    }, delay);
  }
}
