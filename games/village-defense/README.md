# Thanh Lang - visual/building prototype 0.2.0

Human-scale 3D village, rendered in the browser. This release is a **scene and construction prototype**, not a complete defense game. There are no enemy waves, economy simulation or soldier commands yet. Villagers follow predefined road routes.

## Scope

- Four house variants, timber/plaster/stone/thatch materials, irregular leaf silhouettes, ground-blended roads, farms, fences, well, chimney smoke.
- 1 world unit = 1 metre; houses have a 6 x 8 metre footprint, people are approximately 1.75 metres tall.
- Oriented-rectangle placement validation, specific rejection reasons, resource costs, selection, cancel and undo/refund.
- Local browser saving after build/undo, with explicit Save and validation on restore. This is not a cloud save. Clearing browser data deletes the local save.
- Two quality settings, bounded camera, pause, photo mode, small-screen layout.
- Shared procedural templates and instancing. Preview disposal does not destroy geometry/materials shared with placed buildings.

## Controls

WASD/arrows move, Q/E orbit, mouse wheel zooms, left drag pans, right drag orbits, middle drag pans. Left click selects/builds. R rotates 15 degrees. Esc cancels construction. Ctrl/Cmd+Z undoes the last player-built item. Space pauses villagers. H hides UI. Touch supports dragging and two-finger pinch; full mobile interaction QA is separate from the desktop playthrough.

## Dependencies and operating cost

Uses the repository's existing `../../shared/three.js` (Three.js 0.160.1). No new runtime libraries, remote art assets, backend, paid service or build step. First load needs the existing Three.js CDN. All new art textures are generated on the client.

Only this game's directory is changed, plus an opt-in QA workflow. The Hai Trinh game and shared engine are not modified.

## Tests

`node --test games/village-defense/tests/domain.test.mjs`

The `Thanh Lang visual and interaction QA` workflow runs on grouped changes pushed to `preview/thanh-lang`, or manually. It does not run on every main-branch commit. It uses pinned, isolated test dependencies, one standard Linux job with a 12-minute timeout, and retains screenshots for 7 days. The browser test uses real Chromium/WebGL rendering and mouse/keyboard input; screenshots and JSON results are uploaded as artifacts. SwiftShader rendering is a visual/functional check, not a representative end-user FPS benchmark.

Tests cover valid/invalid rotated placement, overlap, roads, farms, resources, save validation, mouse construction, undo, reload, selection, camera, pause, quality switching, repeated preview cleanup and narrow layout. Review the workflow report for actual pass/fail results; having test code is not itself proof of a pass.
