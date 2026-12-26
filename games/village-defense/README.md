# Thanh Lang - Alpha 0.2.0

Browser-only 3D village defense. This directory is independent of Hai Trinh.
Uses the repository's existing `../../shared/three.js` (Three.js 0.160.1 via CDN).
No new framework, asset CDN, paid service or build pipeline is introduced.
The initial library load requires internet access; this is not yet a PWA.

## Changes

- Reorganized HUD: resource counters and rates, settlement goals, separate wave panel,
  contextual building inspector, interactive minimap, categorized construction cards,
  pause/speed controls, quality settings and local save status.
- Human-scale buildings, weathered procedural materials, shingle roofs, smooth-edged
  dirt roads, varied facades, alpha-tested foliage and instanced structural details.
- Construction timers, production with automatic worker allocation, housing capacity,
  population growth, barracks recruitment, automatic guards/towers, five manually
  triggered raids, destructible structures, gates, upgrades and repairs.
- Bounded simulation: 70 buildings, 12 guards, up to 20 enemies per wave.
- Versioned, validated localStorage saves between raids. Failed/unfinished raids
  do not overwrite the last between-raid save. No cloud synchronization.

## Validation

Run `npm run check` and `npm test` from this directory. No npm install is needed.
The 14 model tests cover footprints, placement, construction, resource charging,
recruitment, upgrades, gates, wave transitions, defeat, save validation and routing.
HUD rectangle checks were run at 1920x1080, 1366x768, 1024x768, 800x600 and 390x844.
These are code/layout checks, not a recorded play session or a GPU benchmark.

## Known limitations

This remains an alpha, not a release-quality replacement for a commercial reference.
3D appearance and frame rate on user hardware are not confirmed for this revision.
Assets are procedural, not production sculpted/rigged GLB models. Civilian road
movement is presentation-only: economic output is computed per staffed building.
Alarm currently hides civilians in shelter rather than simulating individual evacuation.
The AI uses a coarse grid and attacks blockers when no route exists. Units do not
form formations, stand on walls, or have sophisticated line-of-sight decisions.
Combat balance and long-session behavior still need a later dedicated validation pass.
