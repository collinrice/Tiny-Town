import { describe, expect, it } from 'vitest';
import { BAG, CELLS, INFO, KINDS, RANKS, cellScore, makeDeck, preview, rankFor, totalScore, type Board, type Kind } from '../src/game/rules';

const at = (cells: Record<number, Kind>): Board => Array.from({ length: CELLS }, (_, i) => cells[i] ?? null);

describe('scoring', () => {
  it('scores each building the way its card says', () => {
    // 12 is the centre; 7, 11, 13 and 17 are beside it.
    expect(cellScore(at({ 12: 'cottage', 7: 'cottage', 11: 'cottage', 13: 'garden' }), 12)).toBe(4);
    expect(cellScore(at({ 12: 'garden', 7: 'cottage', 11: 'cottage', 13: 'garden' }), 12)).toBe(4);
    expect(cellScore(at({ 12: 'windmill', 7: 'garden', 11: 'cottage', 13: 'garden' }), 12)).toBe(3);
    expect(cellScore(at({ 12: 'bakery', 7: 'windmill', 11: 'cottage', 13: 'bakery' }), 12)).toBe(2);
  });
  it('counts each new kind once for a fountain, and never another fountain', () => {
    expect(cellScore(at({ 12: 'fountain', 7: 'garden', 11: 'garden', 13: 'cottage', 17: 'fountain' }), 12)).toBe(4);
  });
  it('lets a bell tower hear along its row and column only', () => {
    expect(cellScore(at({ 12: 'belltower', 10: 'cottage', 14: 'cottage', 2: 'cottage', 6: 'cottage' }), 12)).toBe(3);
  });
  it('counts all eight buildings around a temple', () => {
    expect(cellScore(at({ 12: 'temple', 6: 'cottage', 7: 'garden', 18: 'bakery', 14: 'cottage' }), 12)).toBe(3);
  });
  it('does not wrap around the edges of the board', () => {
    expect(cellScore(at({ 4: 'cottage', 5: 'cottage' }), 4)).toBe(0);
  });
});

describe('rule text', () => {
  it('states exactly the points the game awards', () => {
    for (const k of KINDS) {
      const { likes, any, anyNewKind, rule } = INFO[k];
      const written = [...rule.matchAll(/([+-])\[(\d+) points?\]/g)].map((m) => Number(m[1] + m[2]));
      expect(written, k).toEqual([...Object.values(likes), any, anyNewKind].filter((n) => n !== undefined));
      for (const other of Object.keys(likes)) expect(rule, k).toMatch(new RegExp(`each (other )?${other}`));
    }
  });
});

describe('preview', () => {
  it('always matches the real change in score, and its parts add up', () => {
    for (let g = 0; g < 200; g++) {
      const board = at({});
      const order = Array.from({ length: CELLS }, (_, i) => i).sort(() => Math.random() - 0.5);
      makeDeck().forEach((kind, t) => {
        const p = preview(board, order[t], kind);
        const before = totalScore(board);
        board[order[t]] = kind;
        expect(p.total).toBe(totalScore(board) - before);
        expect(p.effects.reduce((s, e) => s + e.points, 0)).toBe(p.total);
      });
    }
  });
});

describe('deck and ranks', () => {
  it('deals 25 pieces and never more of a kind than the bag holds', () => {
    for (let g = 0; g < 100; g++) {
      const deck = makeDeck();
      expect(deck).toHaveLength(CELLS);
      for (const k of KINDS) expect(deck.filter((d) => d === k).length).toBeLessThanOrEqual(BAG[k]);
    }
  });
  it('gives a rank for any score', () => {
    expect(rankFor(-3).index).toBe(0);
    expect(rankFor(-3).progress).toBe(0);
    expect(rankFor(59).name).toBe('Little Hamlet');
    expect(rankFor(60).name).toBe('Cozy Village');
    expect(rankFor(999).index).toBe(RANKS.length - 1);
  });
});
