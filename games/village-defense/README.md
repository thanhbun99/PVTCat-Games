# Thanh Lang - Demo Alpha 0.4.0

Single-player 3D village defense for the browser. Open `games/village-defense/` on
GitHub Pages. This directory does not modify Hai Trinh or the shared engine.

## Included in this release

- Merges the previously local 0.3 visual work: 512px procedural surface maps,
  sky, softer terrain transitions, stream texture animation and building props.
  Removes front-yard fences that visually blocked building entrances.
- New title menu: new village, resume/checkpoint summary and settings. The 3D
  scene loads only after starting; returning to the title stops simulation and drawing.
- Three real graphics profiles, with balanced as the default. Profiles change
  drawing-buffer budget, shadow resolution, grass instance count and anisotropy.
  Lighting brightness and game rules do not change between profiles.
- Gesture-initialized Web Audio synthesis: interface/build/recruitment cues,
  attack warning, result cues, a quiet wind bed and occasional bird calls.
  Master volume, sound and ambience toggles persist. No audio files are downloaded.
- Victory/defeat dialogs with actual session statistics, continue-building after
  victory, and restore-checkpoint after defeat. Starting over requires confirmation.
- Three loading milestones, error/reload/low-quality recovery, and a single scene
  reused across restarts. No false byte-progress indicator.
- Same save key/schema v2 and unchanged simulation rules. Failed raids do not
  overwrite the last between-raid checkpoint. Saves remain local to the browser.

## Graphics budgets

| Profile | Pixel-ratio cap | Drawing-buffer pixel cap | Shadow map | Grass | Frame cap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Low | 1 | 1,440,000 | Off | Off | 30 |
| Balanced | 1.25 | 2,304,000 | 1024 | 45% | 60 |
| High | 1.75 | 3,686,400 | 2048 | 100% | 60 |

These are limits, not measured FPS guarantees. Surface maps are shared; geometry
and materials are reused/instanced. The asset manifest inventories ownership,
engine dependency and budgets. No new framework, hosted service or build CI job.

## Development and release

Run `npm run check` and `npm test` here. No npm install is needed. The checker
validates runtime JavaScript syntax, local module paths, release query versions,
unique HTML IDs, manifest and a 150 KiB own-source budget (not total game size).

The existing shared Three.js entry is pinned to 0.160.1 via jsDelivr. The first
engine request still requires internet access. This is not a PWA/offline package.
Do not overwrite `../../shared/three.js` when updating this game.

## Validation and limitations

See `QA.md`. This is a demo alpha, not a finished commercial product. Models are
procedural, not professionally sculpted/rigged GLB assets. Ambient audio is
synthesized, not a recorded or mastered soundtrack. Civilian movement remains
visual; production is computed per staffed building. Alarm hides civilians in
shelter, and AI remains a coarse-grid prototype. No multiplayer, account system,
cloud save, payments, full mobile controls or production performance certification.

## 0.5.0 - thử nghiệm mô hình Blender (nhánh art/blender-v01)

Tạo sáu mô hình kiến trúc theo mét bằng Blender, lưu nguồn `.blend` chỉnh sửa được và xuất GLB chuẩn glTF. Game thử tải manifest và GLB, dùng mô hình cũ nếu tài nguyên chưa được tạo hoặc không tải được. Chưa thay địa hình, dân làng, hoạt ảnh, nông trại và cổng động. Không thay logic, lưu game v2 hoặc Hải Trình.

Chạy Blender từ gốc game: `blender -b --factory-startup --python-exit-code 1 --python art/build_kit.py -- --game . --review /tmp/thanh-lang-art`.

Workflow chỉ chạy trên nhánh đồ họa khi thay mã tạo asset. Xuất ảnh review và nguồn Blender trong artifact; GLB được ghi vào nhánh riêng sau kiểm tra dung lượng, hình học và footprint. Không tự merge hoặc phát hành Pages. Cần duyệt ảnh render và thử trên GPU thật trước khi phát hành.

## 0.5.1 - architecture refinement and economy kit

Continuous roof shell, overlapping ridge shingles, directional thatch fibers, distinct cottage profiles and front porch. Adds Blender lumberyard, quarry and wheat field matching the existing metric footprints. Nine GLBs, same 20 MiB total limit, lower texture resolution for minor economy props. Real Chromium/SwiftShader integration smoke test loads the game through an HTTP server and checks all nine GLBs, WebGL canvas and the first rendered settlement; uses the exact pinned Three.js 0.160.1 package without relying on CDN availability in CI. Review artifacts include the Blender render and a real browser screenshot. This is not a GPU benchmark or manual playthrough. No changes to saves, game rules, shared engine or main branch.

## 0.5.2 — Living world

Adds separate Blender living kit with three weighted human rigs and two instanced tree species. Runtime walk/idle poses driven by simulation clock, no authored animation clips or combat-specific motion yet. Meadow color, micro-relief, dirt tracks, grass excluded from roads/buildings, compact HUD and closer camera. Architecture GLBs are reused unchanged, with hashes verified before browser smoke. Max living kit 4 MiB, max architecture kit 20 MiB. Review artifacts include closeups, trees and a real Chromium screenshot. No changes to saves, game rules, shared engine or main branch.

## 0.5.3 — PBR environment and art presentation

Actual CC0 photographic terrain maps (preferred Poly Haven Leafy Grass by Charlotte Baglioni and Grass Path 2 by Rob Tuytel; ambientCG Ground037/Ground048 as documented fallbacks). Build-time direct downloads only; exact provenance and SHA-256 recorded beside the local maps. Six 1K JPEGs, 6 MiB max. Ground shader blends materials with the existing road mask, normal and roughness. Improved Blender cutout foliage and joint geometry, woven wool; runtime preserves rig rest quaternions. Render seven construction thumbnails from existing GLBs in Blender. Added removable non-gameplay scenery and compact tray. No architectural rebuild, no gameplay/save changes, no main deployment.
