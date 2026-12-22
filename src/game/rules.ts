/** Pure game rules: no rendering, no storage. */

export const SIZE = 5;
export const CELLS = SIZE * SIZE;

export const KINDS = ['cottage', 'garden', 'windmill', 'bakery', 'fountain', 'belltower', 'temple'] as const;
export type Kind = (typeof KINDS)[number];
export type Cell = Kind | null;
export type Board = Cell[];

/** Where a building looks for the things it cares about. */
export type Reach = 'beside' | 'line' | 'around';

export interface KindInfo {
  name: string;
  reach: Reach;
  /** Points per matching building in reach. Fountains are the exception, see `anyNewKind`. */
  likes: Partial<Record<Kind, number>>;
  /** Points for every building in reach, whatever it is. */
  any?: number;
  /** Points for each *different* kind in reach. */
  anyNewKind?: number;
  /** The rule in plain words. `+[...]` marks points earned and `-[...]` points lost. */
  rule: string;
}

export const INFO: Record<Kind, KindInfo> = {
  cottage: {
    name: 'Cottage',
    reach: 'beside',
    likes: { cottage: 2 },
    rule: 'Earns +[2 points] for each cottage next to it.',
  },
  garden: {
    name: 'Garden',
    reach: 'beside',
    likes: { cottage: 2 },
    rule: 'Earns +[2 points] for each cottage next to it.',
  },
  windmill: {
    name: 'Windmill',
    reach: 'beside',
    likes: { garden: 3, cottage: -3 },
    rule: 'Earns +[3 points] for each garden next to it. Loses -[3 points] for each cottage.',
  },
  bakery: {
    name: 'Bakery',
    reach: 'beside',
    likes: { windmill: 4, cottage: 1, bakery: -3 },
    rule: 'Earns +[4 points] for each windmill next to it and +[1 point] for each cottage. Loses -[3 points] for each other bakery.',
  },
  fountain: {
    name: 'Fountain',
    reach: 'beside',
    likes: {},
    anyNewKind: 2,
    rule: 'Earns +[2 points] for each different kind of building next to it, except other fountains.',
  },
  belltower: {
    name: 'Bell Tower',
    reach: 'line',
    likes: { cottage: 1 },
    rule: 'Earns +[1 point] for each cottage in the same row or column.',
  },
  temple: {
    name: 'Temple',
    reach: 'around',
    likes: {},
    any: 1,
    rule: 'Earns +[1 point] for each building around it, including diagonally.',
  },
};

export const xy = (i: number) => ({ x: i % SIZE, y: Math.floor(i / SIZE) });

const build = (test: (dx: number, dy: number) => boolean) =>
  Array.from({ length: CELLS }, (_, i) => {
    const a = xy(i);
    return Array.from({ length: CELLS }, (_, j) => j).filter((j) => {
      const b = xy(j);
      return j !== i && test(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    });
  });

/** Every reach is symmetric: if a can see b, b can see a. */
export const REACH: Record<Reach, number[][]> = {
  beside: build((dx, dy) => dx + dy === 1),
  line: build((dx, dy) => dx === 0 || dy === 0),
  around: build((dx, dy) => Math.max(dx, dy) === 1),
};

/** Every cell that could possibly care about cell `i`. */
const NEAR = REACH.beside.map((_, i) => [...new Set(Object.values(REACH).flatMap((r) => r[i]))].sort((a, b) => a - b));

/** What the building at `i` is earning right now. */
export function cellScore(board: Board, i: number): number {
  const kind = board[i];
  if (!kind) return 0;
  const { reach, likes, any = 0, anyNewKind = 0 } = INFO[kind];
  let score = 0;
  const seen: Kind[] = [];
  for (const j of REACH[reach][i]) {
    const other = board[j];
    if (!other) continue;
    score += (likes[other] ?? 0) + any;
    if (anyNewKind && other !== kind && !seen.includes(other)) {
      score += anyNewKind;
      seen.push(other);
    }
  }
  return score;
}

export const totalScore = (board: Board) => board.reduce<number>((sum, _, i) => sum + cellScore(board, i), 0);

/** How the new building and one existing building affect each other. */
export interface Effect {
  cell: number;
  /** What the existing building gains from the new one. */
  gives: number;
  /** What the new building gains from the existing one. */
  gets: number;
}

export interface Preview {
  total: number;
  /** What the new building itself earns. The rest goes to its neighbours. */
  own: number;
  effects: Effect[];
}

/** What would happen if `kind` were placed at `i`. */
export function preview(board: Board, i: number, kind: Kind): Preview {
  const next = board.slice();
  next[i] = kind;
  const info = INFO[kind];
  const seen = new Set<Kind>();
  const effects: Effect[] = [];
  let own = 0;
  let total = 0;
  for (const j of NEAR[i]) {
    const other = board[j];
    if (!other) continue;
    // What the neighbour gains from us...
    const gives = cellScore(next, j) - cellScore(board, j);
    // ...plus what we gain from the neighbour.
    let gets = 0;
    if (REACH[info.reach][i].includes(j)) {
      gets = (info.likes[other] ?? 0) + (info.any ?? 0);
      if (info.anyNewKind && other !== kind && !seen.has(other)) gets += info.anyNewKind;
      seen.add(other);
    }
    if (gives || gets) effects.push({ cell: j, gives, gets });
    own += gets;
    total += gives + gets;
  }
  return { total, own, effects };
}

/** One spare of the common pieces, so she can never be quite sure what is left. */
export const BAG: Record<Kind, number> = {
  cottage: 9,
  garden: 6,
  windmill: 3,
  bakery: 3,
  fountain: 3,
  belltower: 2,
  temple: 1,
};

export function makeDeck(random: () => number = Math.random): Kind[] {
  const bag = KINDS.flatMap((k) => Array<Kind>(BAG[k]).fill(k));
  const shuffle = <T>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return shuffle(bag).slice(0, CELLS);
}

/** Tuned with tools/simulate.ts: careless play lands near 55, careful play near 95. */
export const RANKS = [
  { at: 0, name: 'Quiet Meadow' },
  { at: 45, name: 'Little Hamlet' },
  { at: 60, name: 'Cozy Village' },
  { at: 75, name: 'Blooming Town' },
  { at: 88, name: 'Golden Town' },
  { at: 100, name: 'Dream Town' },
  { at: 110, name: 'True Elysium' },
] as const;

export function rankFor(score: number) {
  let index = 0;
  RANKS.forEach((r, i) => {
    if (score >= r.at) index = i;
  });
  const next = RANKS[index + 1];
  const from = RANKS[index].at;
  const progress = next ? Math.max(0, (score - from) / (next.at - from)) : 1;
  return { index, name: RANKS[index].name, next, progress };
}
