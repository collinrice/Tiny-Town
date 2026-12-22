# Tiny Town

Elysium, a small puzzle game about building a town in the clouds. Place 25 buildings on a 5×5 island, one at a time. Each game is one day, from morning to lantern-lit night, and takes about two minutes. It installs on an iPhone's home screen and works offline.

## Change the gift note

The words are in [`src/note.ts`](src/note.ts). The repo and the site are public, so anyone can read them.

## Put it on an iPhone

1. In this repo's **Settings → Pages**, set **Source** to **GitHub Actions**. This is only needed once.
2. Push to `main`. The workflow tests, builds and publishes the game to `https://collinrice.github.io/Tiny-Town/`.
3. Open that link in Safari, tap **Share**, then **Add to Home Screen**.

Home screen apps keep their own storage, so open the gift from the icon and not in Safari. After an update, the new version appears the second time the app is opened.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game locally |
| `npm test` | Checks scoring and saving |
| `npm run build` | Builds the site into `dist/` |
| `npm run simulate` | Has bots play many games, to balance the rules |

- `src/game/` holds the rules, ranks and saving. All point values are in `rules.ts`.
- `src/scene/` draws the town with three.js. Every model is built in code in `buildings.ts`.
- `src/ui/` holds the score, tray and dialogs.
- `tools/make-assets.mjs` redraws the app icon and launch screens.
