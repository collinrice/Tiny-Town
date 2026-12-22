import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CELLS, makeDeck, totalScore, type Board } from '../src/game/rules';
import { load, store } from '../src/game/save';

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
});

describe('saving', () => {
  it('resumes a town in progress', () => {
    const s = load();
    s.board[3] = s.deck[0];
    s.best = 71;
    s.noteOpened = true;
    store(s);
    expect(load()).toEqual(s);
  });
  it('keeps the score of a finished town and starts a new one', () => {
    const board: Board = makeDeck();
    store({ board, deck: makeDeck(), best: 0, games: 1, noteOpened: true });
    const s = load();
    expect(s.best).toBe(Math.max(0, totalScore(board)));
    expect(s.board).toEqual(Array(CELLS).fill(null));
  });
  it('survives damaged or blocked storage', () => {
    data.set('elysium-v1', '{"board":[1,2],"best":"x"}');
    expect(load().board).toHaveLength(CELLS);
    data.set('elysium-v1', 'nope');
    expect(load().best).toBe(0);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(() => store(load())).not.toThrow();
  });
});
