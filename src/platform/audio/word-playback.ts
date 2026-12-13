import { playQueue } from './playback-queue';

type PlayAudio = (id: string, signal: AbortSignal) => Promise<void>;

type State = {
  playingId: string | null;
  failureId: string | null;
  continuous: boolean;
  index: number;
  total: number;
  waiting: boolean;
};
const idle: State = {
  playingId: null,
  failureId: null,
  continuous: false,
  index: 0,
  total: 0,
  waiting: false,
};
/** A finite, cancellable queue. A retry resumes the failed word and remaining words. */
export class WordPlayback {
  private state: State = idle;
  private listeners = new Set<() => void>();
  private controller: AbortController | null = null;
  private retryPlan: {
    ids: string[];
    index: number;
    gap: number;
    continuous: boolean;
    playAudio: PlayAudio;
  } | null = null;
  constructor(private readonly playAudio: PlayAudio) {}
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(state: State) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  stop = () => {
    this.controller?.abort();
    this.controller = null;
    this.retryPlan = null;
    this.update(idle);
  };
  play = (id: string, playAudio = this.playAudio) => this.start([id], 0, 0, false, playAudio);
  playSequence = (ids: string[], gap = 0, continuous = false, playAudio = this.playAudio) =>
    this.start(ids, 0, gap, continuous, playAudio);
  retry = () => {
    const plan = this.retryPlan;
    if (plan) this.start(plan.ids, plan.index, plan.gap, plan.continuous, plan.playAudio);
  };
  private start(
    ids: string[],
    from: number,
    gap: number,
    continuous: boolean,
    playAudio: PlayAudio,
  ) {
    this.stop();
    if (!ids.length) return;
    const controller = new AbortController();
    this.controller = controller;
    let index = from;
    void playQueue({
      items: ids,
      from,
      signal: controller.signal,
      play: (id, position) => {
        index = position;
        this.update({ ...idle, playingId: id, continuous, index, total: ids.length });
        return playAudio(id, controller.signal);
      },
      gap: () => gap,
      waiting: () => this.update({ ...this.state, waiting: true }),
    }).then(
      () => {
        if (this.controller !== controller) return;
        this.controller = null;
        this.update(idle);
      },
      () => {
        if (this.controller !== controller) return;
        this.retryPlan = { ids, index, gap, continuous, playAudio };
        this.controller = null;
        this.update({ ...idle, failureId: ids[index]!, index, total: ids.length });
      },
    );
  }
}
