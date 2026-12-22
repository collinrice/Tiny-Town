import { BAG, INFO, KINDS, RANKS, rankFor, type Kind } from '../game/rules';
import { NOTE } from '../note';
import { el, replay, signed, tone } from './dom';

type Pictures = Record<Kind, HTMLCanvasElement>;
type Locate = () => { x: number; y: number };

const REACH_WORDS = { beside: 'for each one beside it', line: 'for each in its row and column', around: 'touching it, corners too' };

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
  private next = el('div');
  private left = el('span');
  private afterBox = el('div.after', {}, el('span', {}, 'Next'), this.next, this.left);
  private coach = el('div.coach.away');
  private tray = el('section.tray.away', {}, this.now, this.about, this.afterBox, this.coach);
  private finish = el('section.finish.away');
  private shownRank = 0;
  private current?: Kind;

  constructor(private root: HTMLElement, private pictures: Pictures, private on: { menu: () => void }) {
    this.hud = el('header.hud.away', {}, this.bestBox, el('div.tally', {}, this.score, this.rank),
      el('button.round', { onclick: () => this.on.menu(), ariaLabel: 'How to play' }, '?'));
    root.append(this.pins, this.hud, this.tray, this.finish, el('div.turn.sticker', {}, 'Turn me upright!'));
  }

  /** Space the interface takes at the top and bottom of the screen. */
  insets() {
    const top = this.hud.offsetTop + this.hud.offsetHeight + 6;
    const panel = this.finish.classList.contains('away') ? this.tray : this.finish;
    return { top: panel === this.finish ? this.hud.offsetTop : top, bottom: panel.offsetHeight };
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
    this.current = kind;
    const picture = this.picture(kind);
    picture.classList.add('in');
    this.now.replaceChildren(picture);
    this.describe(kind);
    this.next.replaceChildren();
    if (next) {
      const small = this.picture(next);
      small.classList.add('in');
      this.next.append(small);
      this.next.setAttribute('aria-label', INFO[next].name);
    }
    this.next.hidden = !next;
    (this.afterBox.firstChild as HTMLElement).textContent = next ? 'Next' : 'Last one';
    this.left.textContent = next ? `${left} to go` : '';
  }

  private describe(kind: Kind, earning?: number) {
    const info = INFO[kind];
    const wants = el('div.wants', { role: 'img', ariaLabel: info.sentence });
    for (const [other, points] of Object.entries(info.likes)) wants.append(el(`div.want.${tone(points)}`, {}, this.picture(other as Kind), signed(points)));
    if (wants.childElementCount > 2) wants.classList.add('many');
    if (info.any) wants.append(el('div.want.wide', {}, signed(info.any), el('span', {}, 'per building')));
    if (info.anyNewKind) wants.append(el('div.want.wide', {}, signed(info.anyNewKind), el('span', {}, 'per different kind')));
    this.about.replaceChildren(el('h2', {}, info.name), wants, el('p', {}, earning === undefined ? info.anyNewKind ? 'beside it' : REACH_WORDS[info.reach] : `Earning ${signed(earning).replace('+', '')} right now`));
  }

  /** Borrows the tray to explain a building that is already in town. */
  inspect(kind: Kind, earning: number) {
    this.now.replaceChildren(this.picture(kind));
    this.describe(kind, earning);
  }

  stopInspecting() {
    if (!this.current) return;
    this.now.replaceChildren(this.picture(this.current));
    this.describe(this.current);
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
    const bubble = el(`button.bubble.${tone(total)}`, { onclick: confirm, ariaLabel: `${signed(total)} points. Build here` }, signed(total));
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
    const goal = r.next ? `${r.next.at - score} more for ${r.next.name}` : 'There is nothing higher. Bravo!';
    this.finish.replaceChildren(
      ...(isBest ? [el('div.ribbon', {}, 'New best!')] : []),
      el('h2', {}, r.name),
      total,
      ladder,
      el('p', {}, isBest ? goal : `Best ${best} · ${goal}`),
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
          restart.textContent = 'Clear this town?';
          return;
        }
        close();
        options.restart();
      },
    }, 'Start over');
    const close: () => void = this.dialog(
      el('div.guide', {},
        el('header', {}, el('h2', {}, 'Who likes whom'), el('button.round', { onclick: () => close(), ariaLabel: 'Close' }, '✕')),
        el('div.scroll', {},
          el('p.how', {}, 'Tap a tile to try a building there, then tap again to build it. Tap one in town to see what it’s earning.'),
          el('ul', {}, ...KINDS.map((k) => el('li', {}, this.picture(k), el('div', {}, el('h3', {}, INFO[k].name, el('small', {}, BAG[k] > 1 ? `up to ${BAG[k]}` : 'just one')), el('p', {}, INFO[k].sentence))))),
          options.canRestart && restart,
          el('button.big.quiet', { onclick: () => { close(); this.note('Close'); } }, 'Read your note again'),
        )),
      'How to play', true);
  }
}
