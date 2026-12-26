import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  advance,
  blank,
  decodeSave,
  isles,
  itinerary,
  record,
  sound,
  startFlight,
  voice,
  type Logbook,
} from '../../src/sky/course';
import { journeyMs, opening } from '../../src/sky/voyage';
import { Flight } from '../../src/sky/flight';
import type { Clock, FlightPort, FlightSound, SkyPreferences } from '../../src/sky/ports';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const lease: Clock = {
  sessionMinutes: 15,
  dailyMinutes: 60,
  reason: null,
  leaseSeconds: 12,
  remainingSeconds: 900,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
function recall() {
  let book = startFlight(blank(), 0);
  for (let i = 0; i < isles[0]!.friends.length; i++) book = advance(book);
  return book;
}
function glideLesson() {
  let book = recall();
  const tasks = itinerary(book.run!);
  for (const t of tasks.slice(book.run!.step)) book = advance(record(book, t, t.target));
  return book;
}
async function setup(initial = recall(), preferences?: SkyPreferences) {
  let stored = JSON.stringify(initial);
  const port = {
    load: vi.fn(async () => decodeSave(stored)),
    save: vi.fn(async (book: Logbook) => {
      stored = JSON.stringify(book);
    }),
    clock: vi.fn(async (running: boolean): Promise<Clock> => ({
      ...lease,
      leaseSeconds: running ? 12 : 0,
    })),
    setStart: vi.fn<FlightPort['setStart']>(),
    limits: vi.fn<FlightPort['limits']>(),
    backup: vi.fn<FlightPort['backup']>(),
  } satisfies FlightPort;
  const audio = {
    play: vi.fn<FlightSound['play']>().mockResolvedValue(undefined),
    unlock: vi.fn(),
    stop: vi.fn(),
    effect: vi.fn(),
  } satisfies FlightSound;
  const game = new Flight(port, audio, preferences);
  await game.load();
  return { game, port, audio, read: () => decodeSave(stored) };
}
const answer = (game: Flight) => game.choose(game.task.choices.indexOf(game.task.target));

it('blocks scoring until the failed prompt has actually finished replaying', async () => {
  const { game, port, audio } = await setup();
  audio.play.mockRejectedValueOnce(new Error('decode'));
  await game.start();
  expect(game.get()).toMatchObject({ page: 'hunt', audioError: true, busy: false });
  await answer(game);
  await game.assist(true);
  const replay = deferred<void>();
  audio.play.mockReturnValueOnce(replay.promise);
  const prompt = game.prompt();
  expect(game.get().busy).toBe(true);
  await answer(game);
  expect(port.save).not.toHaveBeenCalled();
  expect(audio.play).toHaveBeenLastCalledWith([voice('sky_chase')]);
  replay.resolve();
  await prompt;
  expect(audio.play).toHaveBeenLastCalledWith([sound(game.task.word)]);
  expect(game.get()).toMatchObject({ busy: false, audioError: false });
  const pending = answer(game);
  await tick(600);
  await pending;
  expect(game.get().book.run!.independent).toBe(1);
});

it('accepts one tap while a save is pending and never turns a correction into a solo answer', async () => {
  const { game, port, read } = await setup();
  await game.start();
  const task = game.task;
  const wrong = task.choices.findIndex((c) => c !== task.target);
  const save = port.save.getMockImplementation()!;
  const pending = deferred<void>();
  port.save.mockImplementationOnce(async (b) => {
    await pending.promise;
    await save(b);
  });
  const first = game.choose(wrong);
  await Promise.all([answer(game), game.choose(wrong), game.assist(true)]);
  expect(port.save).toHaveBeenCalledTimes(1);
  expect(read().history).toEqual({});
  pending.resolve();
  await tick(400);
  await first;
  expect(game.get()).toMatchObject({ hint: true, busy: false });
  const correction = answer(game);
  await answer(game);
  await tick(600);
  await correction;
  expect(read().history[task.key]).toMatchObject({
    tries: 1,
    solo: 0,
    confusion: task.choices[wrong],
  });
  expect(read().run!.step).toBe(recall().run!.step + 1);
});

it('cancels an in-flight skip on pause and recovers the saved hint on cold launch', async () => {
  const { game, port, audio, read } = await setup();
  await game.start();
  const task = game.task;
  const hint = deferred<void>();
  audio.play.mockReturnValueOnce(hint.promise);
  const pending = game.assist(true);
  await tick();
  expect(audio.play).toHaveBeenLastCalledWith([voice('sky_skip')]);
  game.pause(true);
  expect(port.clock).toHaveBeenLastCalledWith(false);
  expect(audio.play).toHaveBeenLastCalledWith([voice('sky_pause')]);
  hint.resolve();
  await pending;
  await tick(20000);
  expect(game.get().page).toBe('pause');
  expect(read().run).toMatchObject({ step: recall().run!.step, assisted: true, attempted: true });
  const next = new Flight(port, audio);
  await next.load();
  await next.start();
  expect(next.task).toEqual(task);
  expect(next.world().highlight).toBe(task.choices.indexOf(task.target));
  const correction = answer(next);
  await tick(600);
  await correction;
  expect(read().history[task.key]).toMatchObject({ tries: 1, solo: 0, confusion: '提示' });
});

it('keeps a committed first answer when advancing fails, then reloads and retries without double credit', async () => {
  const { game, port, read } = await setup();
  await game.start();
  const task = game.task;
  const pending = answer(game);
  await tick();
  port.save.mockRejectedValueOnce(new Error('disk full'));
  await tick(600);
  await pending;
  expect(game.get().page).toBe('error');
  expect(port.clock).toHaveBeenLastCalledWith(false);
  game.pause();
  expect(game.get().page).toBe('error');
  expect(read().run).toMatchObject({ step: recall().run!.step, independent: 1 });
  await game.load();
  await game.start();
  expect(game.task).toEqual(task);
  const retry = answer(game);
  await tick(600);
  await retry;
  expect(read().history[task.key]).toMatchObject({ tries: 1, solo: 1 });
  expect(read().run!.step).toBe(recall().run!.step + 1);
});

it('discards a late initial heartbeat after an interruption before takeoff', async () => {
  const { game, port, audio } = await setup(blank());
  const grant = deferred<Clock>();
  port.clock.mockReturnValueOnce(grant.promise);
  const starting = game.start();
  await tick();
  expect(port.clock).toHaveBeenLastCalledWith(true);
  game.pause();
  grant.resolve(lease);
  await starting;
  expect(game.active).toBe(false);
  expect(port.clock).toHaveBeenLastCalledWith(false);
  expect(port.save).not.toHaveBeenCalled();
  expect(audio.play).not.toHaveBeenCalled();
});

it.each(['GAME_SESSION_LIMIT', 'GAME_DAILY_LIMIT'])(
  'stops renewal and scoring when the clock reports %s',
  async (reason) => {
    const { game, port, audio } = await setup();
    await game.start();
    port.clock.mockResolvedValueOnce({ ...lease, leaseSeconds: 0, remainingSeconds: 0, reason });
    await tick(6000);
    expect(game.get().page).toBe('error');
    expect(audio.play).toHaveBeenLastCalledWith([voice('game_rest')]);
    await answer(game);
    await tick(30000);
    expect(port.save).not.toHaveBeenCalled();
    expect(port.clock.mock.calls).toEqual([[false], [true], [true], [false]]);
  },
);

it('renewal extends the lease once, then a stalled request cannot revive expired play', async () => {
  const { game, port } = await setup();
  await game.start();
  await tick(6000);
  const late = deferred<Clock>();
  port.clock.mockReturnValueOnce(late.promise);
  await tick(6500);
  expect(game.active).toBe(true);
  expect(port.clock.mock.calls).toEqual([[false], [true], [true], [true]]);
  await tick(6000);
  expect(game.get().page).toBe('pause');
  late.resolve(lease);
  await tick(30000);
  expect(game.get().page).toBe('pause');
  expect(port.clock).toHaveBeenLastCalledWith(false);
  expect(port.save).not.toHaveBeenCalled();
});

it('waits for each tone glide to land exactly once and awards the medal only after the final landing', async () => {
  const { game, read, port } = await setup(glideLesson());
  await game.start();
  const tasks = game.get().tasks;
  expect(tasks.length).toBeGreaterThan(1);
  for (const [step, task] of tasks.entries()) {
    expect(task.kind).toBe('tone');
    expect(game.task).toEqual(task);
    const pending = answer(game);
    game.landed();
    await tick(600);
    await pending;
    expect(game.get()).toMatchObject({ page: 'glide', busy: false });
    expect(game.world().tone).toBe(task.choices.indexOf(task.target));
    await answer(game);
    await tick(1000);
    expect(read().run!.step).toBe(step);
    expect(read().medals).toEqual([3]);
    game.landed();
    game.landed();
    await tick(500);
    expect(read().history[task.key]).toMatchObject({ tries: 1, solo: 1 });
    if (step + 1 < tasks.length) expect(read().run!.step).toBe(step + 1);
  }
  expect(game.get().page).toBe('finish');
  expect(read().medals).toEqual([3, 3]);
  expect(read().run).toBeUndefined();
  expect(port.clock).toHaveBeenLastCalledWith(false);
});

it('never grants a score or celebrates if the first answer cannot be written', async () => {
  const { game, port, read, audio } = await setup();
  await game.start();
  const snapshot = read();
  port.save.mockRejectedValueOnce(new Error('REVISION_CONFLICT'));
  await answer(game);
  expect(read()).toEqual(snapshot);
  expect(game.get()).toMatchObject({ page: 'error', book: snapshot });
  expect(audio.effect).not.toHaveBeenCalledWith('win');
  await game.load();
  await game.start();
  expect(game.get().book).toEqual(snapshot);
});

it('counts transport latency against short leases before committing the initial flight', async () => {
  const { game, port, read } = await setup(blank());
  const delayed = deferred<Clock>();
  port.clock.mockReturnValueOnce(delayed.promise);
  const pending = game.start();
  await tick(1300);
  delayed.resolve({ ...lease, leaseSeconds: 1, remainingSeconds: 1 });
  await pending;
  expect(game.active).toBe(false);
  expect(port.save).not.toHaveBeenCalled();
  expect(port.clock).toHaveBeenLastCalledWith(false);
  expect(read()).toEqual(blank());
});

it('cancels an interrupted landing and lets a fresh controller finish it without rescoring', async () => {
  const { game, port, audio, read } = await setup(glideLesson());
  await game.start();
  const task = game.task;
  const choice = answer(game);
  await tick(600);
  await choice;
  game.landed();
  await tick(200);
  game.pause();
  await tick(500);
  expect(read().run!.step).toBe(0);
  const resumed = new Flight(port, audio);
  await resumed.load();
  await resumed.start();
  expect(resumed.task).toEqual(task);
  if (resumed.get().page === 'hunt') {
    const again = answer(resumed);
    await tick(600);
    await again;
  }
  expect(resumed.get().page).toBe('glide');
  resumed.landed();
  await tick(500);
  expect(read().run!.step).toBe(1);
  expect(read().history[task.key]).toMatchObject({ tries: 1, solo: 1 });
});

it('finishes the return flight with real targets and resumes at the saved ring', async () => {
  const { game, read, port, audio } = await setup();
  await game.start();
  for (let i = 0; i < 3; i++) {
    const p = answer(game);
    await tick(610);
    await p;
  }
  expect(game.get().page).toBe('rings');
  expect(game.ringWord).toBe(game.get().tasks[3]!.word);
  game.crossed();
  game.crossed();
  await tick(700);
  expect(read().run!.ring).toBe(1);
  game.pause();
  const resumed = new Flight(port, audio);
  await resumed.load();
  await resumed.start();
  expect(resumed.get().page).toBe('rings');
  expect(resumed.get().ring).toBe(1);
  for (let i = 0; i < 2; i++) {
    resumed.crossed();
    await tick(700);
  }
  expect(resumed.get().page).toBe('finish');
  expect(read().medals).toEqual([3]);
  expect(Object.values(read().history).map((r) => r.tries)).toEqual([1, 1, 1]);
});

it('resumes the committed new flight if backgrounded during a route change', async () => {
  const { game, port, read } = await setup(glideLesson());
  const save = port.save.getMockImplementation()!;
  const pending = deferred<void>();
  port.save.mockImplementationOnce(async (b) => {
    await pending.promise;
    await save(b);
  });
  const switching = game.start(0);
  await tick();
  expect(port.save).toHaveBeenCalledTimes(1);
  game.pause();
  pending.resolve();
  await switching;
  expect(read().run?.level).toBe(0);
  await game.start();
  expect(game.get()).toMatchObject({ page: 'hunt', level: 0 });
  expect(port.save).toHaveBeenCalledTimes(1);
});

it('teaches neutral tone in context, speaks the whole word on retry and never scores a corrected gap twice', async () => {
  let b = startFlight({ ...blank(), medals: Array(8).fill(2) }, 7);
  const tasks = itinerary(b.run!);
  for (const t of tasks) {
    if (t.phrase) break;
    b = advance(record(b, t, t.target));
  }
  const { game, audio, read } = await setup(b);
  await game.start();
  const t = game.task;
  expect(t).toMatchObject({ word: 'bà ba', target: 'ba', phrase: { mode: 'gap' } });
  expect(audio.play.mock.calls).toEqual([
    [[voice('sky_neutral'), voice('sky_gap_2')]],
    [[sound(t.word)]],
  ]);
  const incorrect = game.choose(t.choices.indexOf('bà'));
  await tick(400);
  await incorrect;
  expect(audio.play.mock.calls.slice(-2)).toEqual([[[voice('sky_word_retry')]], [[sound(t.word)]]]);
  const fixed = answer(game);
  await tick(700);
  await fixed;
  expect(read().history[t.key]).toMatchObject({ tries: 1, solo: 0, confusion: 'bà' });
  expect(game.task.kind).toBe('hear');
});

it('updates departure in parent settings without starting the clock, and keeps it unchanged on failure', async () => {
  const { game, port, read } = await setup();
  game.menu('parent');
  port.setStart
    .mockResolvedValueOnce({ ...read(), nextLevel: 22, unlocked: 22 })
    .mockRejectedValueOnce(new Error('conflict'));
  await game.setStart(22);
  expect(game.get().level).toBe(22);
  expect(game.get().book.medals).toEqual([]);
  expect(port.clock).not.toHaveBeenCalledWith(true);
  expect(port.save).not.toHaveBeenCalled();
  await game.setStart(23);
  expect(game.get().level).toBe(22);
  expect(game.get().message).toContain('未保存');
  await game.setStart(42);
  expect(port.setStart).toHaveBeenCalledTimes(2);
});

function device(introduced = true, reduced = false): SkyPreferences {
  const values = { introduced, guidance: true };
  return {
    read: (key) => values[key],
    write: (key, flag) => {
      values[key] = flag;
    },
    reducedMotion: () => reduced,
  };
}

it('introduces the pilot once, times captions to native completion and lets a replay be skipped', async () => {
  const settings = device(false);
  const { game, audio, port } = await setup(blank(), settings);
  const greeting = deferred<void>();
  audio.play.mockReturnValueOnce(greeting.promise);
  await tick(1100);
  expect(game.world().shot).toMatchObject({ kind: 'intro', beat: 0 });
  expect(audio.play.mock.calls).toEqual([[[voice('sky_hello')]]]);
  greeting.resolve();
  await tick();
  expect(audio.play.mock.calls.flat(2)).toEqual(opening.map((line) => line.clip));
  expect(game.get().page).toBe('home');
  expect(settings.read('introduced')).toBe(true);
  await game.load();
  expect(game.get().page).toBe('home');
  const interrupted = deferred<void>();
  audio.play.mockReturnValueOnce(interrupted.promise);
  const replay = game.introduce();
  await tick(500);
  game.skipScene();
  await replay;
  interrupted.resolve();
  await tick(12000);
  expect(audio.play).toHaveBeenCalledTimes(4);
  expect(game.get()).toMatchObject({ page: 'home', busy: false });
  expect(port.clock).not.toHaveBeenCalledWith(true);
  expect(port.save).not.toHaveBeenCalled();
});

it('leaves the intro on interruption and still reaches home when audio fails or stalls', async () => {
  const { game, audio } = await setup(blank(), device(false));
  game.pause();
  await tick(500);
  expect(audio.play).not.toHaveBeenCalled();
  audio.play
    .mockRejectedValueOnce(new Error('route'))
    .mockReturnValueOnce(deferred<void>().promise);
  const intro = game.introduce();
  await tick(13000);
  await intro;
  expect(game.get()).toMatchObject({ page: 'home', busy: false, audioError: false });
});

it('uses the real departure island even when browsing other map stops; starts a single question after arrival', async () => {
  const { game, port, audio, read } = await setup({ ...blank(), unlocked: 12, nextLevel: 2 });
  game.menu('map', 6);
  game.menu('map', 3);
  const trip = game.start(3);
  await tick(journeyMs - 1);
  expect(game.world().shot).toMatchObject({ kind: 'travel', from: 0 });
  expect(game.get()).toMatchObject({ level: 3, page: 'cinema', busy: true });
  expect(game.active).toBe(false);
  await Promise.all([game.choose(0), game.prompt(), game.start(4)]);
  expect(audio.play).not.toHaveBeenCalled();
  expect(read().history).toEqual({});
  await tick(1);
  await trip;
  expect(game.active).toBe(true);
  expect(audio.play.mock.calls.flat(2)).toEqual([voice('sky_learn'), sound(game.task.word)]);
  expect(port.save).toHaveBeenCalledTimes(1);
  game.pause();
  await game.start(4);
  expect(game.world().shot).toBeUndefined();
  expect(game.get().level).toBe(4);
});

it('skips travel without duplicate prompts; backgrounding preserves the exact destination', async () => {
  const { game, audio, read } = await setup({ ...blank(), unlocked: 41 });
  const trip = game.start(0);
  await tick(700);
  game.skipScene();
  game.skipScene();
  await trip;
  await tick(4000);
  expect(audio.play.mock.calls.flat(2)).toEqual([voice('sky_firstflight'), sound(game.task.word)]);
  game.pause();
  const back = game.start(41);
  await tick(900);
  expect(game.world().shot).toMatchObject({ kind: 'travel', from: 0 });
  game.pause();
  await back;
  await tick(4000);
  expect(audio.play).toHaveBeenCalledTimes(2);
  expect(game.get().page).toBe('pause');
  const destination = read();
  expect(destination.run).toMatchObject({ level: 41, step: 0 });
  await game.start();
  expect(game.get()).toMatchObject({ page: 'hunt', book: destination });
  expect(game.world().shot).toBeUndefined();
});

it('honours reduced motion and stops travel when the play lease expires', async () => {
  const initial = { ...blank(), unlocked: 11 };
  const quick = await setup(initial, device(true, true));
  await quick.game.start(1);
  expect(quick.game.active).toBe(true);
  quick.game.pause();
  const { game, port, audio } = await setup(initial);
  port.clock
    .mockResolvedValueOnce({ ...lease, leaseSeconds: 1 })
    .mockReturnValueOnce(deferred<Clock>().promise);
  const trip = game.start(0);
  await tick(4000);
  await trip;
  expect(game.get().page).toBe('pause');
  expect(audio.play).not.toHaveBeenCalled();
  expect(port.clock).toHaveBeenLastCalledWith(false);
});

it('cuts off a running instruction but waits for the actual question through repeated toggles', async () => {
  const settings = device();
  const { game, audio, port } = await setup(recall(), settings);
  const instruction = deferred<void>(),
    target = deferred<void>();
  audio.play.mockReturnValueOnce(instruction.promise).mockReturnValueOnce(target.promise);
  const start = game.start();
  await tick();
  expect(audio.play).toHaveBeenLastCalledWith([voice('sky_chase')]);
  audio.stop.mockClear();
  game.toggleGuidance();
  await tick();
  expect(audio.play).toHaveBeenLastCalledWith([sound(game.task.word)]);
  game.toggleGuidance();
  game.toggleGuidance();
  instruction.resolve();
  await answer(game);
  expect(audio.stop).toHaveBeenCalledTimes(1);
  expect(port.save).not.toHaveBeenCalled();
  expect(game.get().busy).toBe(true);
  target.resolve();
  await start;
  expect(game.get()).toMatchObject({ guidance: false, busy: false, audioError: false });
  game.pause(true);
  const next = new Flight(port, audio, settings);
  await next.load();
  audio.play.mockClear();
  await next.start();
  await next.prompt();
  expect(audio.play.mock.calls.flat(2)).toEqual([sound(next.task.word), sound(next.task.word)]);
  next.toggleGuidance();
  await next.prompt();
  expect(audio.play.mock.calls.flat(2).slice(-2)).toEqual([
    voice('sky_chase'),
    sound(next.task.word),
  ]);
});

it('keeps the complete word, hint and retry audible with instructions disabled', async () => {
  let book = startFlight({ ...blank(), unlocked: 7 }, 7);
  for (const t of itinerary(book.run!)) {
    if (t.phrase) break;
    book = advance(record(book, t, t.target));
  }
  const { game, audio, read } = await setup(book);
  game.toggleGuidance();
  audio.play.mockRejectedValueOnce(new Error('decode'));
  await game.start();
  expect(game.get().audioError).toBe(true);
  await answer(game);
  expect(read()).toEqual(book);
  await game.prompt();
  await game.assist();
  const wrong = game.choose(game.task.choices.findIndex((c) => c !== game.task.target));
  await tick(400);
  await wrong;
  expect(audio.play.mock.calls.flat(2)).toEqual(Array(4).fill(sound('bà ba')));
  expect(read().history[game.task.key]).toMatchObject({ tries: 1, solo: 0 });
});
