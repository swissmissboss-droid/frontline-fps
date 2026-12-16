# Grass Study — 1 × 1 meter patch

A standalone Babylon.js close-up preview of a small grass patch.

## Preview

When GitHub Pages is deployed, open the repository's Pages URL.

## Implementation

- Exact 1.00 m × 1.00 m ground tile
- Approximately 2,000 individually shaped, curved and tapered grass blades
- Blade height, width, bend, direction and color vary procedurally
- Small amount of dry grass variation
- Procedural soil/undergrowth texture
- Directional sunlight, ambient fill and soft shadows
- Blades are combined into one mesh to reduce draw-call overhead
- Drag to orbit, scroll to zoom, right-drag to pan

Babylon.js is loaded from its public CDN, so the preview needs an internet connection.

## World vegetation

- The world currently uses procedural grass blades and a textured grass ground.
- Tree, fir sapling, and imported grass-clump models remain in the repository but are not loaded or spawned.
- The current world intentionally has no trees or flowers.
