# The Grasslands

A browser-based terrain flyover built with Babylon.js.

## World
- The copied Aerial Superiority terrain is the fixed 44 × 44 km base.
- The full landscape is one 640 × 640 terrain mesh created once at startup (about 819,000 triangles).
- No terrain chunks, streaming, or runtime terrain replacement.
- One flat ocean surface sits at sea level (Y = 0 m); animated water detail is texture-only, so the shoreline geometry does not move.
- Terrain and ocean both remain in the scene across the full map.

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
