import curriculum from '../../content/curriculum.json';
import routes from '../../content/sky-isles.json';

export const marks = routes.marks;
export const isles = routes.isles.map((isle, index) => ({
  ...isle,
  title: curriculum.lessons[index]!.title,
  friends: isle.friends.split(' '),
  tones: isle.tones.split(' '),
}));
export const stages = ['云朵伙伴', '声调滑翔', '空中投递'];
export const lastLevel = isles.length * stages.length - 1;
const clips = new Map(
  curriculum.audioRequirements
    .filter((a) => /^audio-(final|initial|whole|rt|tone|syllable)-/.test(a.id))
    .map((a) => [a.transcript, a.id]),
);
export function sound(label: string) {
  const clip = clips.get(label);
  if (!clip) throw new Error('Missing teaching clip ' + label);
  return 'audio/original-' + clip;
}
export const voice = (id: string) => 'voice/ui-' + id;
export const toneIndex = (text: string) =>
  routes.toneVowels.findIndex((row) => [...text].some((c) => row.includes(c)));

type Kind = 'learn' | 'hear' | 'tone' | 'join' | 'whole';
export type Task = {
  kind: Kind;
  word: string;
  parts: string[];
  index: number;
  choices: string[];
  target: string;
  key: string;
  dots: boolean;
};
export type Score = {
  tries: number;
  solo: number;
  streak: number;
  last: number;
  confusion: string;
};
export type Run = {
  level: number;
  step: number;
  seed: number;
  review: string;
  assisted: boolean;
  attempted: boolean;
  independent: number;
  solved?: boolean;
  ring?: number;
};
export type Logbook = {
  version: 1;
  medals: number[];
  history: Record<string, Score>;
  flights: number;
  run?: Run;
  parked?: Run[];
};
export const blank = (): Logbook => ({ version: 1, medals: [], history: {}, flights: 0 });

function shuffled<T>(values: T[], seed: number) {
  const a = [...values];
  let n = (seed + 7) | 0;
  for (let i = a.length - 1; i > 0; i--) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    const j = (n >>> 0) % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
function reviewPool(level: number) {
  return isles.slice(0, Math.floor(level / 3)).flatMap((i) => i.friends);
}
export function startFlight(book: Logbook, level: number): Logbook {
  if (!Number.isInteger(level) || level < 0 || level > lastLevel || level > book.medals.length)
    throw new Error('Locked flight');
  if (book.run?.level === level) return book;
  // A detour on the map keeps the exact question, hint and ring on every other route.
  const saved = book.parked?.find((r) => r.level === level);
  const parked = book.parked?.filter((r) => r.level !== level) ?? [];
  if (book.run) parked.push(book.run);
  if (saved) return { ...book, run: saved, parked };
  const seed = book.flights + level * 41;
  const priority = (v: string) => {
    const p = book.history['hear/' + v];
    return p ? Math.min(p.streak, 3) * 10000 + p.last : -1;
  };
  const review =
    shuffled(reviewPool(level), seed).sort((a, b) => priority(a) - priority(b))[0] ?? '';
  return {
    ...book,
    flights: book.flights + 1,
    parked,
    run: { level, seed, review, step: 0, assisted: false, attempted: false, independent: 0 },
  };
}

export function itinerary(run: Run) {
  const index = Math.floor(run.level / 3);
  const island = isles[index]!;
  const tasks: Task[] = [];
  const known = isles.slice(0, index + 1).flatMap((i) => i.friends);
  function add(kind: Kind, word: string, pool: string[], parts: string[] = [], index = 0) {
    const seed = run.seed + tasks.length * 127;
    const target = kind === 'tone' ? marks[toneIndex(word)]! : (parts[index] ?? word);
    const others = shuffled([...new Set(pool.filter((p) => p !== target))], seed).slice(0, 2);
    const choices = kind === 'tone' ? [...marks] : shuffled([target, ...others], seed + 23);
    tasks.push({
      kind,
      word,
      target,
      parts,
      index,
      choices,
      key: kind + '/' + word + (kind === 'join' ? '/' + index : ''),
      dots: island.dots?.includes(word) ?? false,
    });
  }
  function hear(friend: string, kind: Kind) {
    const group = clips.get(friend)!.split('-')[1];
    const subset = known.filter((v) => clips.get(v)!.split('-')[1] === group);
    const local = island.friends.filter((v) => subset.includes(v));
    const similar = curriculum.knowledgeItems.find((k) => k.symbol === friend)?.confusableIds ?? [];
    const peers = curriculum.knowledgeItems
      .filter((k) => similar.includes(k.id) && subset.includes(k.symbol))
      .map((k) => k.symbol);
    const list = local.includes(friend) && local.length >= 3 ? local : subset;
    const pool = [...new Set([...peers, ...shuffled(list, run.seed + tasks.length)])]
      .filter((s) => s !== friend)
      .slice(0, 2);
    add(kind, friend, pool);
  }
  if (run.level % 3 === 0) {
    island.friends.forEach((f) => hear(f, 'learn'));
    shuffled(island.friends, run.seed).forEach((f) => hear(f, 'hear'));
  } else if (run.level % 3 === 1) {
    island.tones.forEach((w) => add('tone', w, marks));
  } else {
    for (const entry of island.cargo) {
      const [word, ...parts] = entry.split(' ');
      if (!parts.length) {
        const peers = island.cargo.filter((c) => !c.includes(' '));
        add('whole', word!, peers.length >= 3 ? peers : [...peers, ...island.tones]);
        continue;
      }
      parts.forEach((p, k) => {
        const family = clips.get(p)!.split('-')[1];
        const pool = known.filter((s) => clips.get(s)!.split('-')[1] === family);
        const local = island.friends.filter((s) => pool.includes(s));
        add('join', word!, local.includes(p) && local.length >= 3 ? local : pool, parts, k);
      });
    }
  }
  if (run.review) hear(run.review, 'hear');
  return tasks;
}
export function record(book: Logbook, task: Task, choice: string | null): Logbook {
  const run = book.run!;
  const current = itinerary(run)[run.step]!;
  if (
    task.key !== current.key ||
    task.target !== current.target ||
    (choice !== null && !current.choices.includes(choice))
  )
    throw new Error('Unexpected choice');
  if (task.kind === 'learn') return book;
  if (run.attempted)
    return choice === task.target ? { ...book, run: { ...run, solved: true } } : book;
  const solo = choice === task.target;
  const old = book.history[task.key];
  const score: Score = {
    tries: (old?.tries ?? 0) + 1,
    solo: (old?.solo ?? 0) + Number(solo),
    streak: solo ? (old?.streak ?? 0) + 1 : 0,
    last: book.flights,
    confusion: solo ? '' : (choice ?? '提示'),
  };
  return {
    ...book,
    history: { ...book.history, [task.key]: score },
    run: {
      ...run,
      attempted: true,
      solved: solo,
      assisted: !solo,
      independent: run.independent + Number(solo),
    },
  };
}

export function advance(book: Logbook): Logbook {
  const run = book.run!;
  const tasks = itinerary(run);
  if (tasks[run.step]!.kind !== 'learn' && !run.solved) throw new Error('Flight unfinished');
  if (run.step + 1 < tasks.length)
    return {
      ...book,
      run: { ...run, step: run.step + 1, solved: false, attempted: false, assisted: false },
    };
  const medals = [...book.medals];
  const assessed = tasks.filter((t) => t.kind !== 'learn').length;
  const stars =
    1 + Number(run.independent >= assessed * 0.6) + Number(run.independent === assessed);
  medals[run.level] = Math.max(medals[run.level] ?? 0, stars);
  return { ...book, medals, run: undefined };
}

const allowedKeys = new Set(
  isles.flatMap((_, i) =>
    stages.flatMap((_, k) =>
      itinerary(startFlight({ ...blank(), medals: Array(lastLevel).fill(1) }, i * 3 + k).run!)
        .filter((t) => t.kind !== 'learn')
        .map((t) => t.key),
    ),
  ),
);

export function decodeSave(save: string): Logbook {
  if (!save) return blank();
  const b = JSON.parse(save) as Logbook;
  const valid = (n: number, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(n) && n >= 0 && n <= max;
  if (
    b.version !== 1 ||
    !valid(b.flights) ||
    !Array.isArray(b.medals) ||
    b.medals.length > lastLevel + 1 ||
    b.medals.some((x) => !valid(x, 3) || !x) ||
    !b.history ||
    typeof b.history !== 'object' ||
    Array.isArray(b.history) ||
    Object.entries(b.history).some(
      ([k, v]) =>
        !allowedKeys.has(k) ||
        !valid(v.tries) ||
        !valid(v.solo, v.tries) ||
        !valid(v.streak, v.solo) ||
        !valid(v.last, b.flights) ||
        typeof v.confusion !== 'string',
    ) ||
    (b.parked !== undefined && (!Array.isArray(b.parked) || b.parked.length > lastLevel + 1))
  )
    throw new Error('SKY_SAVE_INVALID');
  const seen = new Set<number>();
  const runs = b.run === undefined ? (b.parked ?? []) : [b.run, ...(b.parked ?? [])];
  for (const r of runs) {
    if (
      !r ||
      seen.has(r.level) ||
      !valid(r.level, Math.min(lastLevel, b.medals.length)) ||
      !valid(r.seed) ||
      typeof r.assisted !== 'boolean' ||
      typeof r.attempted !== 'boolean' ||
      !(r.review === '' || reviewPool(r.level).includes(r.review)) ||
      !valid(r.step, itinerary(r).length - 1) ||
      !valid(r.independent, r.step + 1)
    )
      throw new Error('SKY_SAVE_INVALID');
    seen.add(r.level);
    const tasks = itinerary(r);
    if (
      r.ring !== undefined &&
      (!r.solved ||
        r.step !== tasks.length - 1 ||
        r.level % 3 === 1 ||
        !valid(r.ring, returnCargo(tasks, r.level).length - 1))
    )
      throw new Error('SKY_SAVE_INVALID');
    const possible = tasks
      .slice(0, r.step + Number(r.attempted))
      .filter((t) => t.kind !== 'learn').length;
    if (
      r.independent > possible ||
      (r.assisted && !r.attempted) ||
      (r.attempted && tasks[r.step]!.kind === 'learn') ||
      (r.solved !== undefined && typeof r.solved !== 'boolean') ||
      (r.solved && !r.attempted)
    )
      throw new Error('SKY_SAVE_INVALID');
  }
  return b;
}

export function returnCargo(tasks: Task[], level: number) {
  return [...new Set(tasks.filter((t) => t.kind !== 'learn').map((t) => t.word))].slice(
    0,
    3 + Math.floor(level / 15),
  );
}
