# The Grasslands

A browser-based island flyover built with Babylon.js.

## World
- One fixed 400 × 350 meter island created once at startup.
- No terrain chunks are created, streamed, or replaced while moving.
- Irregular coastline, sandy beaches, coves, western cliffs and a cave entrance.
- Central meadow, northern pine forest, eastern woodland and northwest highlands.
- Northeastern freshwater lake and stream outlet to the eastern coast.
- Kenney Nature Kit models load from the preserved `kenney_nature-kit.zip` archive.

## Flight controls
- W / A / S / D: move
- Mouse: look around
- Space: rise
- C: descend
- Shift: fly faster
- R: reset viewpoint
- Escape: release mouse

Touch devices can drag to look and use the RISE / LOWER buttons.

## Deployment
GitHub Pages is deployed by `.github/workflows/deploy.yml`.
