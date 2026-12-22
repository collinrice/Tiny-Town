import { CELLS, KINDS, makeDeck, totalScore, type Board, type Kind } from './rules';

const KEY = 'elysium-v1';

export interface Save {
  board: Board;
  deck: Kind[];
  best: number;
  games: number;
  noteOpened: boolean;
}

export const newTown = (): Pick<Save, 'board' | 'deck'> => ({ board: Array<null>(CELLS).fill(null), deck: makeDeck() });

const isKind = (k: unknown): k is Kind => KINDS.includes(k as Kind);

export function load(): Save {
  const fresh: Save = { ...newTown(), best: 0, games: 0, noteOpened: false };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    if (!s) return fresh;
    fresh.best = Number(s.best) || 0;
    fresh.games = Number(s.games) || 0;
    fresh.noteOpened = s.noteOpened === true;
    const { board, deck } = s;
    const valid =
      Array.isArray(board) && board.length === CELLS && board.every((c) => c === null || isKind(c)) &&
      Array.isArray(deck) && deck.length === CELLS && deck.every(isKind);
    if (valid && board.includes(null)) Object.assign(fresh, { board, deck });
    // The app may have closed before a finished town was celebrated. Its score still counts.
    else if (valid) fresh.best = Math.max(fresh.best, totalScore(board));
  } catch {
    // Storage can be blocked or damaged. The game still works, it just forgets.
  }
  return fresh;
}

export function store(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // See load().
  }
}
