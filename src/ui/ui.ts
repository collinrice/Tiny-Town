import { BAG, CELLS, INFO, KINDS, RANKS, rankFor, type Kind } from '../game/rules';
import { NOTE } from '../note';
import { el, replay, signed, tone } from './dom';

type Pictures = Record<Kind, HTMLCanvasElement>;
type Locate = () => { x: number; y: number };

const points = (n: number) => (Math.abs(n) === 1 ? 'point' : 'points');

/** Turns a rule's `+[2 points]` marks into coloured text. */
const ruleText = (rule: string) =>
  rule.split(/([+-]\[[^\]]*\])/).map((part) => (/^[+-]\[/.test(part) ? el(`b.${part[0] === '+' ? 'good' : 'bad'}`, {}, part.slice(2, -1)) : part));

export class UI {
  private best = el('b.sticker', {}, '0');
  private bestBox = el('div.best', {}, el('small', {}, 'Best'), this.best);
  private score = el('div.score.sticker', { role: 'status' }, '0');
  private rankFill = el('i');
  private rankName = el('span');
  private rank = el('div.rank', {}, this.rankFill, this.rankName);
  private hud: HTMLElement;
  private pins = el('div.pins');
  private pinned = new Map<HTMLElement, Locate>();
  private previews: HTMLElement[] = [];
  private now = el('div.now');
  private about = el('div.about');
  private side = el('div.side');
  private coach = el('div.coach.away');
  private tray = el('section.tray.away', {}, this.now, this.about, this.side, this.coach);
  private finish = el('section.finish.away');
  private shownRank = 0;
  private current?: { kind: Kind; next?: Kind; left: number };

  constructor(private root: HTMLElement, private pictures: Pictures, private on: { menu: () => void; tray: () => void }) {
    this.hud = el('header.hud.away', {}, this.bestBox, el('div.tally', {}, this.score, this.rank),
      el('button.round', { onclick: () => this.on.menu(), ariaLabel: 'How to play' }, '?'));
    this.tray.addEventListener('click', () => this.on.tray());
    root.append(this.pins, this.hud, this.tray, this.finish, el('div.turn.sticker', {}, 'Please turn your phone upright'));
  }

  /** Space the interface takes at the top and bottom of the screen. */
  insets(roomForHint: boolean) {
    const top = this.hud.offsetTop + this.hud.offsetHeight + 6;
    const panel = this.finish.classList.contains('away') ? this.tray : this.finish;
    return { top: panel === this.finish ? this.hud.offsetTop : top, bottom: panel.offsetHeight + (roomForHint ? this.coach.offsetHeight + 22 : 0) };
  }

  picture(kind: Kind) {
    const source = this.pictures[kind];
    const c = el<HTMLCanvasElement>('canvas', { width: source.width, height: source.height, ariaHidden: 'true' });
    c.getContext('2d')!.drawImage(source, 0, 0);
    return c;
  }

  // --- Score ----------------------------------------------------------

  setScore(score: number, best: number, change = 0) {
    this.score.textContent = signed(score).replace('+', '');
    this.best.textContent = String(best);
    // Keeps its place in the row, so the score stays centred
    this.bestBox.style.visibility = best > 0 ? '' : 'hidden';
    const r = rankFor(score);
    this.rankName.textContent = r.name;
    this.rankFill.style.transform = `scaleX(${r.progress})`;
    if (change) {
      this.score.classList.remove('bump', 'ouch');
      replay(this.score, change > 0 ? 'bump' : 'ouch');
    }
    const rose = change > 0 && r.index > this.shownRank;
    this.shownRank = r.index;
    if (rose) replay(this.rank, 'up');
  }

  // --- Tray -----------------------------------------------------------

  deal(kind: Kind, next: Kind | undefined, left: number) {
    this.current = { kind, next, left };
    this.showCurrent('in');
  }

  private showCurrent(animation = '') {
    if (!this.current) return;
    const { kind, next, left } = this.current;
    this.describe(kind, left === 1 ? 'Last building' : `Building ${CELLS + 1 - left} of ${CELLS}`, animation);
    this.side.replaceChildren();
    if (!next) return;
    const picture = this.picture(next);
    if (animation) picture.classList.add(animation);
    this.side.append(el('span', {}, 'Up next'), el('div.frame', {}, picture), el('span', {}, INFO[next].name));
  }

  private describe(kind: Kind, label: string, animation = '') {
    const picture = this.picture(kind);
    if (animation) picture.classList.add(animation);
    this.now.replaceChildren(picture);
    this.about.replaceChildren(el('small', {}, label), el('h2', {}, INFO[kind].name), el('p', {}, ...ruleText(INFO[kind].rule)));
  }

  /** Spells out the score change while a building hovers over a tile. */
  explain(text: string) {
    this.about.querySelector('small')!.textContent = 'If you build here';
    this.about.querySelector('p')!.replaceChildren(...ruleText(text));
  }

  /** Borrows the tray to explain a building that is already in town. */
  inspect(kind: Kind, earning: number) {
    this.describe(kind, 'In your town');
    this.side.replaceChildren(el('span', {}, earning < 0 ? 'Losing' : 'Earning'), el(`div.frame.${tone(earning)}`, {}, String(Math.abs(earning))), el('span', {}, points(earning)));
  }

  /** Goes back to the building that is up now. */
  showPiece() {
    this.showCurrent();
  }

  say(text: string | null) {
    this.coach.classList.toggle('away', !text);
    if (text) this.coach.textContent = text;
  }

  showPlay(visible: boolean) {
    this.hud.classList.toggle('away', !visible);
    this.tray.classList.toggle('away', !visible);
  }

  // --- Labels pinned to the town -----------------------------------------

  private pin(node: HTMLElement, where: Locate, seconds?: number) {
    const holder = el('div.pin', {}, node);
    this.pinned.set(holder, where);
    this.pins.append(holder);
    if (seconds) setTimeout(() => this.unpin(holder), seconds * 1000);
    return holder;
  }

  private unpin(holder: HTMLElement) {
    this.pinned.delete(holder);
    holder.remove();
  }

  movePins() {
    const width = this.root.clientWidth;
    for (const [node, where] of this.pinned) {
      const p = where();
      node.style.transform = `translate(${Math.min(width - 44, Math.max(44, p.x)).toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
  }

  preview(total: number, bubbleAt: Locate, parts: { points: number; where: Locate }[], confirm: () => void) {
    this.clearPreview();
    for (const p of parts) this.previews.push(this.pin(el(`div.chip.sticker.preview.${tone(p.points)}`, {}, signed(p.points)), p.where));
    const bubble = el(`button.bubble.${tone(total)}`, { onclick: confirm, ariaLabel: `Build here for ${signed(total)} ${points(total)}` }, signed(total));
    this.previews.push(this.pin(bubble, bubbleAt));
    this.movePins();
  }

  clearPreview() {
    this.previews.forEach((p) => this.unpin(p));
    this.previews = [];
  }

  pop(points: number, where: Locate) {
    this.pin(el(`div.chip.sticker.scored.${tone(points)}`, {}, signed(points)), where, 0.95);
    this.movePins();
  }

  cheer(text: string, where: Locate) {
    this.pin(el('div.cheer.sticker', {}, text), where, 1.35);
    this.movePins();
  }

  // --- End of the day -----------------------------------------------------

  showFinish(score: number, best: number, isBest: boolean, again: () => void) {
    const r = rankFor(score);
    const total = el('div.total', {}, '0');
    const ladder = el('div.ladder', { ariaHidden: 'true' });
    RANKS.forEach((_, i) => {
      const step = el('i');
      step.style.setProperty('--fill', String(i <= r.index ? 1 : i === r.index + 1 ? r.progress : 0));
      step.style.setProperty('--wait', `${0.5 + i * 0.13}s`);
      ladder.append(step);
    });
    const goal = r.next ? `Score ${r.next.at} to reach ${r.next.name}.` : 'That’s the highest rank there is. Bravo!';
    this.finish.replaceChildren(
      ...(isBest ? [el('div.ribbon', {}, 'New best score!')] : []),
      el('h2', {}, r.name),
      total,
      ladder,
      ...(isBest ? [] : [el('p', {}, `Your best score is ${best}.`)]),
      el('p', {}, goal),
      el('button.big', { onclick: again }, 'Build again'),
    );
    this.finish.classList.remove('away');
    requestAnimationFrame(() => requestAnimationFrame(() => ladder.classList.add('go')));
    const start = performance.now() + 250;
    const count = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / 900));
      total.textContent = String(Math.round(score * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(count);
      else total.animate({ scale: [1, 1.18, 1] }, { duration: 320, easing: 'ease-out' });
    };
    requestAnimationFrame(count);
  }

  hideFinish() {
    this.finish.classList.add('away');
  }

  // --- Welcome, note and guide ----------------------------------------------

  welcome() {
    const w = el('div.welcome', {}, el('h1.sticker', {}, 'Elysium'), el('p', {}, 'Tap to open'));
    this.root.append(w);
    return () => {
      w.classList.add('away');
      setTimeout(() => w.remove(), 400);
    };
  }

  private dialog(content: HTMLElement, label: string, dismissable: boolean) {
    const shade = el('div.shade', { role: 'dialog', ariaModal: 'true', ariaLabel: label }, content);
    const close = () => {
      shade.classList.add('leaving');
      setTimeout(() => shade.remove(), 220);
    };
    if (dismissable) shade.addEventListener('click', (e) => e.target === shade && close());
    this.root.append(shade);
    return close;
  }

  note(button: string, done?: () => void) {
    const close = this.dialog(
      el('div.note', {}, el('h2', {}, NOTE.heading), ...NOTE.lines.map((l) => el('p', {}, l)), el('p.from', {}, NOTE.signature),
        el('button.big', { onclick: () => { close(); done?.(); } }, button)),
      'A note for you', false);
  }

  guide(options: { canRestart: boolean; restart: () => void }) {
    let sure = false;
    const restart = el<HTMLButtonElement>('button.big.quiet', {
      onclick: () => {
        if (!sure) {
          sure = true;
          restart.textContent = 'Tap again to clear this town';
          return;
        }
        close();
        options.restart();
      },
    }, 'Start a new town');
    const close: () => void = this.dialog(
      el('div.guide', {},
        el('header', {}, el('h2', {}, 'How to play'), el('button.round', { onclick: () => close(), ariaLabel: 'Close' }, '✕')),
        el('div.scroll', {},
          ...[
            'Fill the island with 25 buildings. Each one earns points from the buildings around it.',
            'Tap a tile to see how your building would score there. Tap the same tile again to build it.',
            'Tap a finished building to see what it’s earning.',
          ].map((text) => el('p.how', {}, text)),
          el('h3', {}, 'The buildings'),
          el('p.how', {}, '“Next to” means sharing a side. Corners don’t count.'),
          el('ul', {}, ...KINDS.map((k) => el('li', {}, this.picture(k), el('div', {}, el('h3', {}, INFO[k].name, el('small', {}, BAG[k] > 1 ? `up to ${BAG[k]} per town` : 'at most one per town')), el('p', {}, ...ruleText(INFO[k].rule)))))),
          options.canRestart && restart,
          el('button.big.quiet', { onclick: () => { close(); this.note('Close'); } }, 'Read your note again'),
        )),
      'How to play', true);
  }
}
