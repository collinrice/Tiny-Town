import './ui/style.css';
import { KINDS, cellScore, preview, totalScore, type Kind, type Preview } from './game/rules';
import { explain } from './game/explain';
import { load, newTown, store } from './game/save';
import { Stage } from './scene/stage';
import { model } from './scene/buildings';
import { el } from './ui/dom';
import { tap } from './ui/haptics';
import { UI } from './ui/ui';

const root = document.getElementById('app')!;
const save = load();

type Mode = 'gift' | 'reading' | 'playing' | 'finished';
let mode: Mode = 'reading';
let stage: Stage;
let ui: UI;
let ghost: ({ cell: number } & Preview) | null = null;
/** The score on screen, which catches up with the real one as points pop. */
let shown = 0;
let inspecting = 0;
let inspected: number | null = null;
/** Raised on every new town, so late animations from the last one are ignored. */
let town = 0;

const placed = () => save.board.filter(Boolean).length;
const piece = () => save.deck[placed()] as Kind | undefined;
const above = (cell: number, extra = 0) => {
  const kind = save.board[cell] ?? piece();
  const height = kind ? model(kind).height : 0.6;
  return () => stage.project(cell, height + extra);
};

const bubbleAt = (cell: number) => above(cell, 0.95);

/** Keeps a neighbour's label clear of the big bubble over the new building. */
const besideBubble = (cell: number, ghostCell: number) => () => {
  const p = stage.project(cell, 0.25);
  const bubble = bubbleAt(ghostCell)();
  const dx = p.x - bubble.x;
  if (Math.abs(p.y - bubble.y) < 36 && Math.abs(dx) < 50) {
    if (Math.abs(dx) < 10) p.y = bubble.y - 38;
    else p.x = bubble.x + Math.sign(dx) * 50;
  }
  return p;
};

function layout() {
  stage.resize(root.clientWidth, root.clientHeight);
  fit();
}

function fit() {
  const { top, bottom } = ui.insets(learning());
  if (mode === 'gift') stage.setInsets(root.clientHeight * 0.2, root.clientHeight * 0.16);
  else stage.setInsets(top, bottom);
}

function deal() {
  const kind = piece();
  if (kind) ui.deal(kind, save.deck[placed() + 1], save.deck.length - placed());
}

/** Only the first town gets hints, and only until she has the hang of it. */
const learning = () => save.games === 0 && mode === 'playing' && placed() < 3;

function coach() {
  if (!learning()) ui.say(null);
  else if (ghost) ui.say('Tap the same tile again to build');
  else ui.say(placed() < 2 ? 'Tap a tile to try your building there' : 'Good neighbors earn you points');
}

function stopInspecting() {
  if (!inspecting) return;
  clearTimeout(inspecting);
  inspecting = 0;
  inspected = null;
  stage.paint();
  ui.showPiece();
}

function cancel() {
  if (ghost) ui.showPiece();
  ghost = null;
  stage.hideGhost();
  ui.clearPreview();
  coach();
}

function tryAt(cell: number) {
  const kind = piece();
  if (!kind || ghost?.cell === cell) return;
  stopInspecting();
  const p = preview(save.board, cell, kind);
  ghost = { cell, ...p };
  stage.showGhost(cell, kind, p.effects);
  // Every number sits on the building that earns it
  const parts = p.effects.filter((e) => e.gives).map((e) => ({ points: e.gives, where: besideBubble(e.cell, cell) }));
  if (p.own && parts.length) parts.push({ points: p.own, where: () => stage.project(cell, -0.1) });
  ui.preview(p.total, bubbleAt(cell), parts, confirm);
  ui.explain(explain(kind, p.own, p.effects.map((e) => ({ kind: save.board[e.cell]!, gives: e.gives }))));
  coach();
}

function inspect(cell: number) {
  const kind = save.board[cell];
  if (!kind) return;
  const again = inspected === cell;
  stopInspecting();
  cancel();
  stage.hop(cell);
  if (mode !== 'playing' || again) return;
  inspected = cell;
  stage.inspect(cell);
  ui.inspect(kind, cellScore(save.board, cell));
  inspecting = window.setTimeout(stopInspecting, 3500);
}

const CHEERS: [number, string][] = [[13, 'Heavenly!'], [10, 'Wonderful!'], [7, 'Lovely!']];

function confirm() {
  const kind = piece();
  if (!ghost || !kind || mode !== 'playing') return;
  const { cell, total, own, effects } = ghost;
  ghost = null;
  ui.clearPreview();
  tap();
  save.board[cell] = kind;
  store(save);
  const last = !piece();
  const today = town;

  stage.setTime(save.board);
  stage.build(() => {
    if (today !== town) return;
    effects.forEach((e, i) => stage.after(0.06 + i * 0.09, () => today === town && stage.hop(e.cell, e.gives + e.gets)));
    // The new building's own points first, then whatever it brings its neighbours
    const pops = [{ cell, points: own }, ...effects.map((e) => ({ cell: e.cell, points: e.gives }))].filter((p) => p.points);
    pops.forEach((p, i) =>
      stage.after(0.06 + i * 0.12, () => {
        if (today !== town) return;
        ui.pop(p.points, above(p.cell, 0.3));
        shown += p.points;
        ui.setScore(shown, save.best, p.points);
      }),
    );
    const cheer = CHEERS.find(([at]) => total >= at);
    if (cheer) {
      stage.after(0.25 + effects.length * 0.12, () => {
        if (today !== town) return;
        ui.cheer(cheer[1], above(cell, 1.3));
        stage.petals(cell, 14 + total * 2);
      });
    }
    if (last) stage.after(1 + effects.length * 0.12, () => today === town && finish());
  });
  deal();
  coach();
  fit();
}

function finish() {
  mode = 'finished';
  const score = totalScore(save.board);
  const isBest = score > save.best;
  save.best = Math.max(save.best, score);
  save.games++;
  store(save);
  ui.showPlay(false);
  ui.showFinish(score, save.best, isBest, restart);
  stage.celebrate(isBest);
  fit();
}

function restart() {
  town++;
  tap();
  stopInspecting();
  ghost = null;
  Object.assign(save, newTown());
  store(save);
  stage.clearTown();
  ui.clearPreview();
  ui.hideFinish();
  play();
}

function play() {
  mode = 'playing';
  shown = totalScore(save.board);
  ui.setScore(shown, save.best);
  ui.showPlay(true);
  deal();
  coach();
  fit();
}

function listen(canvas: HTMLCanvasElement) {
  let press: { id: number; onGhost: boolean; start: number | null } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    if (mode === 'gift') return openGift();
    const { cell, onGhost } = stage.pick(e.clientX, e.clientY);
    press = { id: e.pointerId, onGhost: mode === 'playing' && onGhost, start: cell };
    if (press.onGhost) return;
    if (cell === null) {
      stopInspecting();
      cancel();
    }
    else if (save.board[cell]) inspect(cell);
    else if (mode === 'playing') tryAt(cell);
  });
  // Keep the finger down and slide to try other tiles
  canvas.addEventListener('pointermove', (e) => {
    if (!press || press.id !== e.pointerId || mode !== 'playing') return;
    const { cell } = stage.pick(e.clientX, e.clientY);
    if (cell === null || cell === press.start || save.board[cell]) return;
    press.start = cell;
    press.onGhost = false;
    tryAt(cell);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (press?.id === e.pointerId && press.onGhost) confirm();
    press = null;
  });
  canvas.addEventListener('pointercancel', () => (press = null));
}

let closeWelcome: (() => void) | undefined;

function openGift() {
  mode = 'reading';
  tap();
  closeWelcome?.();
  stage.openGift();
  stage.after(0.85, () =>
    ui.note('Start building', () => {
      save.noteOpened = true;
      store(save);
      play();
    }),
  );
}

async function boot() {
  // The sign is painted onto a texture, so its font has to be there first
  await Promise.race([
    Promise.all([document.fonts.load('40px "Bagel Fat One"', 'Elysium'), document.fonts.load('700 16px "Zen Maru Gothic"')]),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});

  const canvas = el<HTMLCanvasElement>('canvas');
  root.append(canvas);
  stage = new Stage(canvas);
  const pictures = Object.fromEntries(KINDS.map((k) => [k, stage.portrait(k, 426)])) as Record<Kind, HTMLCanvasElement>;
  ui = new UI(root, pictures, {
    tray: stopInspecting,
    menu: () => {
      cancel();
      stopInspecting();
      ui.guide({ canRestart: placed() > 0, restart });
    },
  });
  stage.onFrame = () => ui.movePins();
  listen(canvas);
  stage.setBoard(save.board);

  if (save.noteOpened) play();
  else {
    mode = 'gift';
    stage.showGift();
    closeWelcome = ui.welcome();
  }
  layout();
  new ResizeObserver(layout).observe(root);
  stage.start();
  // iOS sometimes throws away graphics memory in the background. The town is saved, so just reopen it.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) setTimeout(() => stage.lost && location.reload(), 800);
  });
  root.classList.add('ready');

  if (import.meta.env.DEV) Object.assign(window, { stage, ui, save });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
  }
}

boot().catch((error) => {
  console.error(error);
  root.replaceChildren(el('p', { style: 'padding:40vh 32px 0;text-align:center;color:#fff;font-weight:700' }, 'The town could not load. Please close the app and open it again.'));
  root.classList.add('ready');
});
