import {
  advance,
  blank,
  currentLevel,
  isles,
  itinerary,
  lastLevel,
  record,
  returnCargo,
  sound,
  startFlight,
  toneIndex,
  voice,
  type Logbook,
  type Task,
} from './course';
import type { Clock, FlightPort, FlightSound } from './ports';
import type { WorldState } from './world';

type Page =
  | 'rings'
  | 'boot'
  | 'home'
  | 'map'
  | 'gate'
  | 'parent'
  | 'hunt'
  | 'glide'
  | 'pause'
  | 'finish'
  | 'error';
type State = {
  page: Page;
  book: Logbook;
  level: number;
  tasks: Task[];
  busy: boolean;
  approach: number;
  joy: boolean;
  hint: boolean;
  message: string;
  clock?: Clock;
  spoken: string;
  audioError: boolean;
  ring: number;
};
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class Flight {
  private state: State = {
    page: 'boot',
    ring: 0,
    book: blank(),
    level: 0,
    tasks: [],
    busy: true,
    approach: -1,
    joy: false,
    hint: false,
    message: '',
    spoken: '',
    audioError: false,
  };
  private listeners = new Set<() => void>();
  private token = 0;
  private starting = false;
  private timer?: ReturnType<typeof setTimeout>;
  private expiry?: ReturnType<typeof setTimeout>;
  private pending: Promise<void> = Promise.resolve();
  constructor(
    private port: FlightPort,
    private audio: FlightSound,
  ) {}
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  get = () => this.state;
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  get task() {
    return this.state.tasks[this.state.book.run?.step ?? 0]!;
  }
  get active() {
    return this.state.page === 'hunt' || this.state.page === 'glide' || this.state.page === 'rings';
  }
  world = (): WorldState => {
    const s = this.state,
      task = this.task;
    return {
      ring: s.ring,
      level: s.level,
      ready: !s.busy && !s.audioError,
      view:
        s.page === 'rings'
          ? 'rings'
          : this.active
            ? s.page === 'glide'
              ? 'glide'
              : 'hunt'
            : s.page === 'finish'
              ? 'finish'
              : 'dock',
      count: task?.choices.length ?? 0,
      theme: isles[Math.floor(s.level / 3)]!.theme,
      step: s.book.run?.step ?? -1,
      tone: task ? toneIndex(task.word) : 0,
      highlight: task && (task.kind === 'learn' || s.hint) ? task.choices.indexOf(task.target) : -1,
      approach: s.approach,
      joy: s.joy,
      frozen: s.page === 'pause' || s.page === 'parent' || s.page === 'map',
    };
  };
  private stop() {
    this.token++;
    this.audio.stop();
    clearTimeout(this.timer);
    clearTimeout(this.expiry);
    this.timer = undefined;
    this.expiry = undefined;
    this.starting = false;
  }
  private fail(message = '航程暂时无法保存，请重试。') {
    this.stop();
    this.set({ page: 'error', message, busy: false });
    void this.port.clock(false).catch(() => {});
  }
  async load() {
    this.stop();
    const token = this.token;
    try {
      await this.pending.catch(() => {});
      const book = await this.port.load(),
        clock = await this.port.clock(false);
      if (token === this.token)
        this.set({
          page: 'home',
          book,
          level: currentLevel(book),
          clock,
          busy: false,
          joy: false,
          message: '',
          tasks: [],
        });
    } catch {
      if (this.token === token) this.fail('没有读到飞行记录。请检查设备存储，再试一次。');
    }
  }
  menu(page: 'map' | 'gate' | 'home' | 'parent', level = this.state.level) {
    if (this.starting) return;
    this.stop();
    this.set({ page, level, busy: false, joy: false, approach: -1, message: '' });
    if (page === 'parent') {
      const token = this.token;
      void this.port
        .clock(false)
        .then((clock) => {
          if (token === this.token) this.set({ clock });
        })
        .catch(() => {});
    }
  }
  clearMessage() {
    this.set({ message: '' });
  }
  async setStart(level: number) {
    if (
      this.state.busy ||
      this.state.page !== 'parent' ||
      !Number.isInteger(level) ||
      level < 0 ||
      level > lastLevel
    )
      return;
    const token = this.token;
    this.set({ busy: true, message: '' });
    try {
      await this.pending;
      const book = await this.port.setStart(level);
      if (token === this.token)
        this.set({
          book,
          level,
          tasks: [],
          message: '已设为第 ' + (level + 1) + ' 关，回到机场即可起飞。',
        });
    } catch {
      if (token === this.token) this.set({ message: '进度未保存，请重新进入游戏后再试。' });
    } finally {
      if (token === this.token) this.set({ busy: false });
    }
  }
  async parent(save: { session: number; daily: number } | 'restore' | 'export') {
    this.set({ busy: true, message: '' });
    try {
      if (typeof save === 'string') {
        const result = await this.port.backup(save === 'restore');
        if (result === 'restored') {
          await this.load();
          return;
        }
        this.set({ message: result === 'exported' ? '已保存到文件。' : '已取消。' });
      } else {
        await this.port.limits(save.session, save.daily);
        this.set({ clock: await this.port.clock(false), message: '飞行时长已保存。' });
      }
    } catch {
      this.set({ message: '操作未完成，请检查设置或文件。' });
    } finally {
      this.set({ busy: false });
    }
  }
  private async renew(token: number) {
    const start = performance.now();
    const clock = await this.port.clock(true);
    if (token !== this.token) return false;
    const ms = clock.leaseSeconds * 1000 - (performance.now() - start);
    if (clock.reason || ms <= 0) {
      this.fail(
        clock.reason === 'GAME_DAILY_LIMIT'
          ? '今天的飞行结束啦，明天再来吧。'
          : clock.reason === 'GAME_CLOCK_ROLLBACK'
            ? '请家长检查设备时间。'
            : '先休息十分钟，再一起出发吧。',
      );
      void this.audio.play([voice('game_rest')]).catch(() => {});
      return false;
    }
    this.set({ clock });
    clearTimeout(this.expiry);
    this.expiry = setTimeout(() => this.pause(), ms);
    this.timer = setTimeout(
      () => {
        void this.renew(token).catch(() => {
          if (this.token === token) this.fail();
        });
      },
      Math.max(500, ms * 0.45),
    );
    return true;
  }
  private async persist(book: Logbook, token: number) {
    if (token !== this.token) return false;
    try {
      this.pending = this.port.save(book);
      await this.pending;
      if (token !== this.token) return false;
      if (book.run) this.set({ book });
      return true;
    } catch {
      if (token === this.token) this.fail();
      return false;
    }
  }
  async start(requested?: number) {
    if (this.state.busy) return;
    this.stop();
    const token = this.token;
    this.starting = true;
    this.set({ busy: true, message: '', joy: false });
    try {
      this.audio.unlock();
      await this.pending.catch(() => {});
      const saved = await this.port.load();
      if (token !== this.token || !(await this.renew(token))) return;
      // A paused write may have finished after the last frame on screen.
      const level = requested ?? currentLevel(saved);
      const book = startFlight(saved, level);
      if (book !== saved && !(await this.persist(book, token))) return;
      this.set({
        book,
        level,
        page: book.run!.ring === undefined ? 'hunt' : 'rings',
        ring: book.run!.ring ?? 0,
        tasks: itinerary(book.run!),
        approach: -1,
        hint: book.run!.assisted,
      });
      this.starting = false;
      this.audio.effect('start');
      await this.prompt(true);
    } catch {
      if (token === this.token) this.fail('飞行未能启动，请重新读取进度。');
    }
  }
  pause = (speak = false) => {
    if (!this.active && !this.timer && !this.starting) {
      this.audio.stop();
      return;
    }
    this.stop();
    this.set({ page: 'pause', message: '', busy: false, approach: -1, joy: false });
    void this.port.clock(false).catch(() => {});
    if (speak) void this.audio.play([voice('sky_pause')]).catch(() => {});
  };
  private async say(clips: string[], token: number) {
    try {
      await this.audio.play(clips);
      return token === this.token;
    } catch {
      if (token === this.token)
        this.set({
          audioError: true,
          busy: false,
          joy: false,
          approach: -1,
          spoken: '没听清？点喇叭再试一次',
        });
      return false;
    }
  }
  async prompt(intro = false) {
    const task = this.task,
      run = this.state.book.run!,
      token = this.token;
    if (this.state.page === 'rings') {
      await this.ringPrompt();
      return;
    }
    const glide = this.state.page === 'glide';
    const prefix: string[] = [];
    if (task.phrase) {
      const { mode, tip } = task.phrase;
      if (mode === 'chain') prefix.push(voice(task.index === 0 ? 'sky_chain' : 'sky_chain_next'));
      else {
        if (tip && !this.state.tasks.slice(0, run.step).some((t) => t.phrase?.tip === tip))
          prefix.push(voice(tip));
        prefix.push(voice(mode === 'letter' ? 'sky_letter' : 'sky_gap_' + (task.index + 1)));
      }
    } else if (glide) prefix.push(voice('sky_trail'));
    else if (intro && run.step === 0) {
      if (run.level === 0) prefix.push(voice('sky_firstflight'));
      else
        prefix.push(
          voice(
            task.kind === 'learn'
              ? 'sky_learn'
              : task.kind === 'tone'
                ? 'sky_glide'
                : task.kind === 'join'
                  ? 'sky_join'
                  : run.level < 6
                    ? 'sky_chase'
                    : 'sky_whole',
          ),
        );
    } else if (task.kind === 'hear' && this.state.tasks[run.step - 1]?.kind === 'learn')
      prefix.push(voice('sky_chase'));
    else if (task.kind === 'hear' && run.review && run.step === this.state.tasks.length - 1)
      prefix.push(voice('sky_revisit'));
    if (!glide && task.kind === 'join')
      prefix.push(
        voice(
          task.index === 0
            ? 'sky_first'
            : task.parts.length === 3 && task.index === 1
              ? 'sky_next'
              : 'game_ending',
        ),
      );
    const spoken = task.phrase
      ? task.phrase.focus + ' · 第 ' + (task.index + 1) + ' 音'
      : glide
        ? task.word
        : task.kind === 'learn'
          ? '跟着读一读'
          : task.kind === 'tone'
            ? '听声调，选风道'
            : task.kind === 'join'
              ? task.parts.map((c, i) => (i < task.index ? c : '＿')).join(' + ')
              : '听一听，找伙伴';
    this.set({ busy: true, audioError: false, approach: -1, joy: false, spoken });
    if (await this.say([...prefix, sound(task.word)], token)) this.set({ busy: false });
  }
  async assist(skip = false) {
    if (this.state.busy || this.state.audioError || this.state.page !== 'hunt') return;
    const token = this.token,
      task = this.task;
    this.set({ busy: true, hint: true });
    const next = record(this.state.book, task, null);
    if (next !== this.state.book && !(await this.persist(next, token))) return;
    if (!(await this.say([voice(skip ? 'sky_skip' : 'sky_hint'), sound(task.word)], token))) return;
    this.set({ busy: false });
    if (skip) await this.choose(task.choices.indexOf(task.target));
  }
  async choose(i: number) {
    const { busy, page, book, audioError } = this.state;
    if (busy || audioError || page !== 'hunt') return;
    const task = this.task,
      token = this.token;
    const choice = task.choices[i];
    if (!choice) return;
    this.set({ busy: true, approach: i });
    this.audio.effect('wind');
    const next = record(book, task, choice);
    if (next !== book && !(await this.persist(next, token))) return;
    await delay(360);
    if (this.token !== token) return;
    if (choice !== task.target) {
      this.set({ hint: true, spoken: choice + '  →  ' + task.target, approach: -1 });
      if (
        await this.say(
          task.phrase
            ? [voice('sky_word_retry'), sound(task.word)]
            : [
                voice('game_chosen'),
                task.kind === 'tone' ? voice('game_tone_' + (i + 1)) : sound(choice),
                voice('game_target'),
                sound(task.word),
              ],
          token,
        )
      )
        this.set({ busy: false });
      return;
    }
    if (task.phrase) {
      const complete = task.phrase.mode !== 'chain' || task.index === task.parts.length - 1;
      this.set({
        joy: true,
        spoken: complete ? task.word : task.parts.slice(0, task.index + 1).join(' '),
      });
      this.audio.effect('win');
      await delay(complete ? 230 : 370);
      if (this.token !== token) return;
      if (complete && !(await this.say([sound(task.word)], token))) return;
      await this.forward();
      return;
    }
    const last = task.kind === 'join' && task.index + 1 === task.parts.length;
    const feedback =
      task.kind === 'tone'
        ? [voice('game_tone_' + (i + 1)), sound(task.word)]
        : last
          ? [sound(task.target), ...(task.dots ? [voice('sky_jv')] : []), sound(task.word)]
          : [sound(task.target)];
    this.set({
      joy: true,
      spoken: last
        ? task.parts.join(' + ') + ' → ' + task.word
        : task.kind === 'tone'
          ? task.word
          : task.target,
    });
    this.audio.effect('win');
    await delay(210);
    if (token !== this.token || !(await this.say(feedback, token))) return;
    if (task.kind === 'tone' || last) {
      this.set({ page: 'glide', joy: false, spoken: task.word, approach: -1 });
      if (book.run!.step === 0 && !(await this.say([voice('sky_trail')], token))) return;
      this.set({ busy: false });
      return;
    }
    await this.forward();
  }
  note = () => this.audio.effect('pickup');
  landed = () => {
    if (this.state.page !== 'glide' || this.state.busy || this.state.audioError) return;
    this.set({ joy: true, busy: true });
    this.audio.effect('win');
    const token = this.token;
    void delay(500).then(() => {
      if (token === this.token) void this.forward();
    });
  };
  private get cargo() {
    return returnCargo(this.state.tasks, this.state.level);
  }
  private async enterRing(ring: number) {
    const { book } = this.state;
    if (!(await this.persist({ ...book, run: { ...book.run!, ring } }, this.token))) return;
    this.set({ page: 'rings', ring, joy: false, approach: -1 });
    await this.ringPrompt();
  }
  get ringWord() {
    return this.cargo[this.state.ring]!;
  }
  private async ringPrompt() {
    const token = this.token;
    this.set({
      busy: true,
      audioError: false,
      spoken: '穿过光环  ' + (this.state.ring + 1) + ' / ' + this.cargo.length,
    });
    if (
      await this.say(
        [...(this.state.ring === 0 ? [voice('sky_rings')] : []), sound(this.ringWord)],
        token,
      )
    )
      this.set({ busy: false });
  }
  crossed = () => {
    if (this.state.page !== 'rings' || this.state.busy || this.state.audioError) return;
    const token = this.token;
    this.set({ busy: true, joy: true });
    this.audio.effect('win');
    void delay(650).then(async () => {
      if (this.token !== token) return;
      if (this.state.ring + 1 === this.cargo.length) {
        await this.forward();
        return;
      }
      await this.enterRing(this.state.ring + 1);
    });
  };
  private async forward() {
    const { book, level, tasks, page } = this.state;
    if (page !== 'rings' && level % 3 !== 1 && book.run!.step === tasks.length - 1) {
      await this.enterRing(0);
      return;
    }
    const next = advance(book);
    if (!(await this.persist(next, this.token))) return;
    if (!next.run) {
      this.stop();
      this.set({ book: next, page: 'finish', busy: false, joy: true, approach: -1 });
      void this.port.clock(false).catch(() => {});
      void this.audio
        .play([
          voice(
            next.medals.filter(Boolean).length === lastLevel + 1 ? 'sky_complete' : 'sky_finish',
          ),
        ])
        .catch(() => {});
    } else {
      this.set({ page: 'hunt', hint: false, joy: false, approach: -1 });
      await this.prompt();
    }
  }
}
