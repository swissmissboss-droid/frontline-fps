# FRONTLINE — First Deployment

A grounded, story-driven first-person browser game prototype built with Babylon.js and TypeScript.

## Current prototype

- First-person WASD movement with mouse look
- Sprinting, crouching, jumping, and environment collisions
- Procedurally built coastal response outpost
- Two squad characters with placeholder 3D models
- Dialogue and interaction system
- Communications-terminal story event and emergency lighting
- Mission objective progression and extraction trigger
- Easy / Normal / Hard guidance settings
- Traditional FPS-style HUD, pause menu, settings, and local checkpoint saving

This first prototype focuses on exploration, character interaction, and scripted story events. Character models and environment assets are procedural placeholders and will be replaced with authored assets as the project develops.

## Run locally

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Deployment

The GitHub Actions workflow builds the Vite project and publishes the `dist` folder to GitHub Pages. The Vite base path is configured for:

https://swissmissboss-droid.github.io/frontline-fps/

In GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions** if it is not already selected.

## Controls

- **WASD** — Move
- **Mouse** — Look
- **Shift** — Sprint
- **Ctrl** — Crouch
- **Space** — Jump
- **E** — Interact
- **Esc** — Pause

## Project direction

A five-mission fictional campaign with grounded visual direction, balanced action and exploration, in-game dialogue and scripted events, three difficulty settings, and a traditional FPS HUD.