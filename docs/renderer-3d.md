# 3D renderer prototype

Branch: `feat/3d-renderer`. Combat and economy are retained; movement now uses shared terrain and pathfinding.

## Rendering

Three.js 0.187.0, WebGL 2, perspective camera, a smooth elevated sphere with elevation and a separate water mesh. Hemisphere, directional and rim lights illuminate MeshStandardMaterial surfaces; directional shadow mapping gives ground contact and volume. The canvas covers the viewport and keeps the existing mobile HUD.

The planet radius is 5 world units multiplied by the square root of the world's size factor. Model dimensions are fixed world units: hero body approximately 0.37 high, trees approximately 0.372, houses approximately 0.49. Model scale does not change during combat, on zoom, or to compensate for a larger world. Camera distance changes for zoom and viewport framing.

`dist/models-3d.js` defines original models from rounded boxes, cylinders, cones and smooth spheres. One articulated adventurer represents a group. The six enemy appearances remain recognizable. No sprites, billboard characters, downloaded models, textures or runtime CDN requests are used. Damage text and battle progress use a DOM overlay, not character imagery.

## Animation

Hero leg and arm joints follow the simulation's travelled-distance gait. Attack arm, wrist, sword and torso consume `attackPose()` directly: wind-up fills 70% of the attack interval, forward swing fills 30%, and damage is applied by the unchanged simulation at contact. Repeated cycles connect without resetting the weapon pose. A mesh sack appears while carried loot is positive and disappears only on delivery. Monsters bob/flap and recoil at hit events, then collapse and shrink on defeat.

## Performance and lifecycle

Repeated scenery uses InstancedMesh. Each enemy skin has a shared articulated prototype; its leaf transforms are evaluated into instanced batches, keeping draw-call count independent of enemy count. Back-side idle animation work is skipped after initialization. Defeated instance transforms are zeroed. GPU instance resources and world-specific geometries are disposed when replacing a world.

First-world browser observation: approximately 150 render calls and 499,000 triangles, including the scene's shadow work. This is a desktop cloud-browser observation, not a mobile-device FPS guarantee. Pixel ratio is capped at 1.75; shadow resolution is 2048. Further testing on real iPhone hardware remains useful.

## Interaction and build

Drag rotates the globe, wheel/two-finger gestures change camera distance. Placement raycasts against the actual terrain/water meshes; model selection uses front-facing projected world positions with touch tolerance. Existing hold tooltips, upgrades, prestige and saves remain in the HUD.

Run `npm ci`, then `npm run dev`. `npm run build` copies the pinned Three.js module/core and its MIT license into `dist/vendor/`. Those generated files are excluded from Git but included in deployment archives. The site makes no runtime requests to a third-party asset host. WebGL 2 initialization failure displays a clear message.

Tests: `npm run test:navigation` for walkable spawning, obstacle detours, route segments, movement and save migration; `npm test` for game rules and `npm run test:3d` for 3D bounds, real mesh types, fixed model scales, articulated gait/wind-up/swing, carried-bag visibility, hit/death poses and 180/1800-instance batch counts.

## Terrain and navigation

`terrain.js` supplies the same elevation, sea level and mountain exclusion zones to rendering and simulation. Seven mountain clusters have rock slopes and snowy peaks. Trees use 60% of their previous dimensions. A subdivided icosphere supplies a connected land navigation graph; A* routes are smoothed only where the full arc is walkable. Monsters and bases use the largest connected land region so every target is reachable. Heroes follow cached waypoints rather than crossing water or mountains. A return trip keeps its destination unless a new base is built.

Save version 8 relocates old bases, enemies and heroes onto accessible land, preserves economy and cleared targets, and invalidates obsolete routes.

## Smooth surfaces

Terrain uses an indexed 256 × 192 sphere grid; sea uses 192 × 128. Terrain normals are derived from central differences of the shared continuous height field, including the seam and poles. Elevation-based vertex colors blend shore, grass, rock and snow without per-triangle color noise. Rounded boxes preserve previous dimensions; spheres, cones and cylinders use smooth normals and denser radial segments. Instancing and articulated animations are retained. The renderer uses built-in antialiasing and the supported PCF shadow map.

## Mountain silhouettes

Each existing blocked mountain region now contains an asymmetric five-peak ridge with narrow summits, saddles, radial rock buttresses and gullies. The continuous height field is shared with object placement. Snow follows high elevation and slope rather than coating an entire rounded cap; rock color follows the mountain region. The mountain exclusion footprint stays unchanged, preserving existing routes and entity positions.

## Random worlds and global distribution

Save version 9 stores `worldSeed` independently of world difficulty. New runs, prestige and next worlds generate a fresh seed; load keeps it. Seeded sea basins and mountain locations leave broad land corridors around the globe. Enemy spawning is stratified across all eight spherical octants (22–23 targets each in world one), with rejection against terrain and the connected navigation graph. All systems use the saved seed for terrain. Migration redistributes existing targets while preserving IDs, completion, carried gold and progression, relocates bases and clears cached routes. Navigation tests cover global distribution and full reachability for multiple seeds.

## Landscape revision 10

Continuous trilinear noise on sphere coordinates deforms elongated, meandering sea basins and mountain chains. Ridge height varies along a chain; higher frequency noise adds erosion detail. The same fields drive render elevation, exclusion zones, navigation and vegetation density. Save migration 10 preserves economy and completion while relocating entities to the new terrain. Navigation arc checks use 0.002 radians and additional clearance near irregular shores.

Seeded decoration adds mixed conifers and broadleaf trees, shrubs, grass and flowers. A deterministic road network follows traversable arcs and rounds bends only when both connecting segments are safe. Dirt ribbons and stone beds conform to terrain; stone roads also have instanced paving blocks. Road-adjacent vegetation is suppressed. Individual road geometries are disposed when the world changes. Equal outer header grid columns keep the treasury at the same viewport center as the title and progress.

## Connected road network

Road generation grows one rooted network from the first settlement. Each destination attaches to a sampled point on an existing branch; parent and junction indices preserve exact connectivity. Safe quadratic fillets replace waypoint corners, with adaptive radius near terrain obstacles and short tangent-aligned branch approaches. Endpoints remain fixed. Paving is spaced by world distance instead of curve sample index. Tests verify shared junction coordinates, traversable segments and bounded heading changes.

## Road specification update

The canonical road behavior is now described in `roads.md`, replacing the older mixed-surface branching implementation. Exactly one continuous stone loop is generated; other roads are dirt access trails to visible landmarks. A clearance-aware navigation graph protects the complete ribbon. Road rendering is isolated in `roads-3d.js`: projection onto actual terrain triangles, subdivision across width, procedural staggered stone surfacing, soft dirt verges, and stone-over-dirt priority at junctions. New settlement access roads preserve previous paths and camera orientation.
