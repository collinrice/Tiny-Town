/**
 * Plays many games with simple bots, to balance the rules and set the ranks.
 *   npm run simulate -- [seconds per bot] [bot,bot] ['{"windmill":{"garden":3}}']
 */
import { CELLS, INFO, KINDS, cellScore, makeDeck, preview, totalScore, type Board, type Kind } from '../src/game/rules';

const SECONDS = Number(process.argv[2] ?? 8);
const ONLY = process.argv[3]?.split(',');
/** Try out different point values without touching the rules. */
for (const [k, likes] of Object.entries(JSON.parse(process.argv[4] ?? '{}'))) Object.assign(INFO[k as Kind].likes, likes);
type Bot = (b: Board, k: Kind, next: Kind | undefined) => number;
const empties = (b: Board) => b.flatMap((c, i) => (c ? [] : [i]));
const pick = (b: Board, value: (i: number) => number) => {
  let best = -1;
  let bestV = -Infinity;
  for (const i of empties(b)) {
    const v = value(i) + Math.random() * 0.01;
    if (v > bestV) [best, bestV] = [i, v];
  }
  return best;
};
const gain = (b: Board, i: number, k: Kind) => preview(b, i, k).total;
const place = (b: Board, i: number, k: Kind) => {
  const n = b.slice();
  n[i] = k;
  return n;
};
const lookahead = (b: Board, i: number, k: Kind, next?: Kind) => {
  if (!next) return gain(b, i, k);
  const after = place(b, i, k);
  const e = empties(after);
  return gain(b, i, k) + (e.length ? Math.max(...e.map((j) => gain(after, j, next))) : 0);
};
/** Lookahead, then judges finalists by finishing the game greedily with random draws. */
const planner: Bot = (b, k, next) => {
  const e = empties(b);
  const short = e.map((i) => [i, lookahead(b, i, k, next)] as const).sort((a, c) => c[1] - a[1]).slice(0, 6);
  const rolls = Array.from({ length: 6 }, () => makeDeck());
  let best = short[0][0];
  let bestV = -Infinity;
  for (const [i] of short) {
    let v = 0;
    for (const roll of rolls) {
      let s = place(b, i, k);
      let first = next;
      for (let n = e.length - 1, r = 0; n > 0; n--) {
        const piece: Kind = first ?? roll[r++];
        first = undefined;
        s = place(s, pick(s, (j) => gain(s, j, piece)), piece);
      }
      v += totalScore(s);
    }
    if (v > bestV) [best, bestV] = [i, v];
  }
  return best;
};
const bots: Record<string, Bot> = {
  random: (b) => pick(b, () => 0),
  greedy: (b, k) => pick(b, (i) => gain(b, i, k)),
  lookahead: (b, k, n) => pick(b, (i) => lookahead(b, i, k, n)),
  planner,
};
for (const [name, bot] of Object.entries(bots)) {
  if (ONLY && !ONLY.includes(name)) continue;
  const stop = Date.now() + SECONDS * 1000;
  let games = 0;
  const scores: number[] = [];
  const earned = Object.fromEntries(KINDS.map((k) => [k, [0, 0]])) as Record<Kind, [number, number]>;
  let zero = 0, bad = 0, big = 0;
  for (; games < 4000 && Date.now() < stop; games++) {
    const deck = makeDeck();
    let b: Board = Array(CELLS).fill(null);
    deck.forEach((k, t) => {
      const i = bot(b, k, deck[t + 1]);
      const d = gain(b, i, k);
      if (t && d === 0) zero++;
      if (d < 0) bad++;
      if (d >= 8) big++;
      b = place(b, i, k);
    });
    scores.push(totalScore(b));
    b.forEach((k, i) => { earned[k!][0] += cellScore(b, i); earned[k!][1]++; });
  }
  scores.sort((a, b) => a - b);
  const q = (p: number) => scores[Math.min(games - 1, Math.floor(p * games))];
  console.log(name.padEnd(10), `${games} games`, 'min/10/50/90/99/max', q(0), q(0.1), q(0.5), q(0.9), q(0.99), q(1),
    '| per game: zero', (zero / games).toFixed(1), 'negative', (bad / games).toFixed(1), 'big(8+)', (big / games).toFixed(1));
  console.log('  avg earned each:', KINDS.map((k) => `${k} ${(earned[k][0] / earned[k][1]).toFixed(1)}`).join(', '));
}
