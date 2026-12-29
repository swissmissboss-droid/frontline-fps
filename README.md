# The Grasslands

A browser-based terrain flyover built with Babylon.js.

## World
- The copied Aerial Superiority terrain is the fixed 44 × 44 km base.
- The full terrain mesh is created once at startup; no terrain chunks stream or regenerate while moving.
- The scene contains only the terrain and surrounding ocean.
- The terrain's underwater floor is below sea level; the water surface is at y = 0 m.
- Ocean waves fade out in shallow water to keep the shoreline stable.

## Flight controls
- W / A / S / D or arrow keys: move horizontally
- Mouse: look around (click the scene to capture the mouse)
- Space: rise
- C: descend
- Shift: faster flight
- R: reset viewpoint
- Escape: release mouse

Touch devices can drag to look and use the on-screen movement and RISE / LOWER controls.

## Deployment
GitHub Pages is deployed by `.github/workflows/deploy.yml`.
