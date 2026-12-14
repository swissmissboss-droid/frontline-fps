# PROJECT FRONTLINE

A browser-based first-person campaign prototype built with Babylon.js.

## Current implementation

The live game is implemented in `index.html`. That file contains the page structure, styling, and the active JavaScript game application. Babylon.js is loaded by the page from its public CDN.

The `src/main.ts` and `src/style.css` files are retained from the earlier Vite/TypeScript prototype. They are not loaded by the current `index.html` page.

## Current game content

- Two selectable campaign missions: First Deployment and Iron Tide
- Procedurally constructed 3D environments and materials
- First-person movement, mouse look, sprinting, crouching, and jumping
- Squad characters, dialogue, objectives, and interactable mission equipment
- Power-grid and signal-decryption logic puzzles
- Mission checkpoints and saved settings
- Difficulty selection, HUD, briefing, pause, settings, and completion screens
- Procedural environmental audio and sound effects

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

Vite prints a local development URL after the server starts. The active page loads Babylon.js from a CDN, so an internet connection is needed for the 3D engine to load.

## Build

```bash
npm run build
npm run preview
```

The build first syntax-checks the active inline JavaScript in `index.html`, then type-checks the retained TypeScript project and creates the Vite output.

## Deployment

GitHub Actions builds the site and publishes the `dist` directory to GitHub Pages.

Live site: https://swissmissboss-droid.github.io/frontline-fps/

The Vite base path is configured for `/frontline-fps/`.

## Controls

- **WASD** — Move
- **Mouse** — Look
- **Shift** — Sprint
- **Ctrl** or **C** — Crouch
- **Space** — Jump
- **E** — Interact
- **Tab** — Mission briefing
- **Esc** — Pause
