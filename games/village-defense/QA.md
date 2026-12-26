# Demo Alpha 0.4.0 validation

## Executed

- JavaScript syntax and local-import graph; release query versions, HTML IDs and
  source-size/asset-manifest checks.
- 14 existing simulation tests: unchanged economy, construction, recruitment,
  combat transitions, navigation, validation and save behavior.
- 6 presentation tests: preferences/default migration, blocked/corrupt storage,
  graphics pixel budgets, v2 save compatibility, unavailable/muted audio startup.
- 9 browser-harness checks: lazy start; menu sizing at 1920x1080, 1366x768,
  800x600 and 390x844; preferences; pause-at-title/resume; three quality callbacks;
  defeat checkpoint restoration; victory/free-building; new-game confirmation
  and a single canvas; failed-engine recovery without save deletion.

The browser harness evaluated local source modules in memory with a renderer test
double and controlled outcome/error inputs. It did NOT load the real Three.js
renderer, play through the waves, measure GPU FPS or verify sound quality.
Network access/normal URL navigation were unavailable in this test environment.
Only the real menu HTML/CSS was captured for the preview image.

## Still required before a public commercial release

Actual GPU/browser checks (Chrome/Edge/Firefox/Safari on representative hardware),
visual review of the merged 0.3 art, audio listening, balancing, long-session and
context-loss behavior under real GPU pressure. Confirm Pages deployment separately.
No claim of production readiness or tested desktop/mobile performance is made.
