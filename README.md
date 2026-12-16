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

- `fir_saplings_optimized.glb` contains three fir sapling variants used in forest biomes.
- `assets/grass/grass_medium_01_1k.gltf` uses its adjacent binary geometry and texture files.
- Grass clumps are scattered across open grassland and forest terrain and combined per terrain chunk.
