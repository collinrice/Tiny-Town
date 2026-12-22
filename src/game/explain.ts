import { INFO, type Kind } from './rules';

const word = (kind: Kind, many: boolean) => {
  const name = INFO[kind].name.toLowerCase();
  if (!many) return name;
  return name.endsWith('y') ? `${name.slice(0, -1)}ies` : `${name}s`;
};

const amount = (n: number) => `${n > 0 ? '+' : '-'}[${Math.abs(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}]`;

/** Says in plain words who earns what, using the same `+[...]` marks as the rules. */
export function explain(kind: Kind, own: number, neighbours: { kind: Kind; gives: number }[]): string {
  const total = (sign: number) => neighbours.reduce((sum, n) => sum + (Math.sign(n.gives) === sign ? n.gives : 0), 0);
  const up = total(1);
  const down = total(-1);
  /** Names one or two kinds of neighbour. More than that would not fit, and would not help. */
  const who = (sign: number) => {
    const some = neighbours.filter((n) => Math.sign(n.gives) === sign);
    const kinds = [...new Set(some.map((n) => n.kind))];
    if (kinds.length > (down ? 1 : 2)) return 'its neighbors';
    const names = kinds.map((k) => (k === kind ? 'other ' : '') + word(k, some.filter((n) => n.kind === k).length > 1));
    return `the ${names.join(' and ')}`;
  };

  const me = `This ${word(kind, false)}`;
  const first = own > 0 ? `${me} earns ${amount(own)}.` : own < 0 ? `${me} loses ${amount(own)}.` : `${me} earns nothing${up || down ? '' : ' yet'}.`;
  if (!up && !down) return first;
  const also = own > 0 ? 'also ' : '';
  if (!down) return `${first} It ${also}brings ${who(1)} ${amount(up)}.`;
  if (!up) return `${first} It ${own < 0 ? 'also ' : ''}costs ${who(-1)} ${amount(down)}.`;
  return `${first} It ${also}brings ${who(1)} ${amount(up)}, but costs ${who(-1)} ${amount(down)}.`;
}
