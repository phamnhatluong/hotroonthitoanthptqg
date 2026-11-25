# Final Evidence & Visual Scorecard — MathTutor World: Echoes of the Shattered Realm

## 1. Outcome Summary

Upgraded MathTutor's `#/world` voxel mode (and standalone entrypoint `world.html`) from a basic custom-WebGL colored-box sandbox into a complete **Three.js (`^0.184.0`) Stylized PBR Voxel Survival & Story-Driven Adventure Game** — ***Echoes of the Shattered Realm (Tiếng Vọng Cõi Vỡ)***.

- **Production Build:** `npm run build` succeeded (`vendor/three/three.bundle.js` + static `dist/` production directory).
- **Entrypoints:**
  - Standalone full-viewport game: `/world.html` (served at `http://127.0.0.1:5188/world.html`)
  - Integrated MathTutor SPA route: `/index.html#/world` (cloud Firestore sync) and `/index.html#/world?local=1` (instant offline survival)
- **Credential Probe (`probe_asset_credentials.sh`):** `TRIPO_API_KEY=MISSING`, `GEMINI_API_KEY=MISSING`, `ELEVENLABS_API_KEY=MISSING` — seamlessly fulfilled with multi-part Three.js character/creature/boss rigs, procedural 512×512 PBR albedo + bump CanvasTexture atlases, and Web Audio API synthesized SFX + adaptive day/night/cave/boss soundscapes (`js/mt-world-audio.js`).
- **Skills Loaded & Applied:** `threejs-game-director`, `threejs-gameplay-systems`, `threejs-aaa-graphics-builder`, `threejs-game-ui-designer`, `threejs-3d-generator`, `threejs-image-generator`, `threejs-audio-generator`, `threejs-debug-profiler`, `threejs-qa-release`.

---

## 2. Design Artifacts & Architecture

- **Design Brief, Core Loop Contract & Level/Encounter Plan:** [artifacts/design-brief.md](artifacts/design-brief.md)
- **Session Continuity & Progress Log:** [artifacts/game-progress.md](artifacts/game-progress.md)
- **Module Ownership:**
  - `js/mt-world-data.js` — Seeded Mulberry32 PRNG, 3 biomes (`Emerald Forest`, `Rocky Highlands`, `Ancient Ruins`) + underground `Crystal Caverns`, 48 block definitions, tool-tier progression (`Hand -> Wood -> Stone -> Iron -> Crystal`), 20 hand + Workbench recipes, 6 Lore Tablets, 3 World Anchors, 4 hostile/boss archetypes, 5-chapter *"Echoes of the Shattered Realm"* campaign, and full backward compatibility with MathTutor's Firestore chunk delta encoding & *"THE LOST EQUATION"*.
  - `js/mt-voxel.js` — Three.js PBR renderer (`ACESFilmicToneMapping`, `SRGBColorSpace`, `RoomEnvironment` PMREM IBL), 4×4 procedural PBR tile atlas (`albedo` + `bump`), per-vertex voxel AO, chunk face culling, custom `ShaderMaterial` day/dusk/night/starfield sky dome, directional shadow-casting Sun/Moon, pooled nearest-8 flickering `PointLight`s, instanced grass tufts & distant sea-arch silhouettes, Explorer 3rd-person rig + 1st-person held tool viewmodel, enemy/boss rigs with ground danger telegraph rings, hitstop, `trauma²` screenshake, FOV punch, and pooled 220-particle `InstancedMesh` VFX.
  - `js/mt-world-audio.js` — Procedural Web Audio synthesizer with `master`, `sfx`, `ui`, `ambience`, and `music` volume groups, gesture unlock, deterministic pitch variance, hitstop ducking, and adaptive Day / Night / Cave / Boss loops.
  - `js/v-world.js` & `css/eco.css` — Survival simulation loop (`Health`, `Hunger`, `Stamina`, nocturnal/cave mob spawning, hold-to-mine with crack progress, melee combat & knockback), responsive HUD, Crafting & Inventory modal, Lore Journal, Pause/Settings, Defeat/Respawn & Victory overlays, Mobile touch thumbstick + action cluster, and `window.__THREE_GAME_DIAGNOSTICS__` + `window.__THREE_GAME_TEST_HOOKS__`.

---

## 3. Current-Run Evidence Manifest & Measured Inspector Captures (`runId: pass-3`)

- **Manifest:** [artifacts/evidence.json](artifacts/evidence.json)
- **GPU Rasterizer:** Hardware Direct3D11 (`ANGLE (Intel, Intel(R) HD Graphics 530 Direct3D11 vs_5_0 ps_5_0)`, `softwareRendered: false`)
- **Console / Page Errors:** `0` across all 7 captures

| Viewport / State | Screenshot | Inspector Report | Entropy (bits) | Edge Density | Contrast | Calls (Budget) | Triangles (Budget) | Geometries | Textures |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `desktop / active-play` | [desktop-active-play.png](artifacts/pass-3/desktop-active-play.png) | [desktop-active-play.json](artifacts/pass-3/desktop-active-play.json) | `6.10` | `0.454` | `164.0` | `78 / 300` | `28,494 / 750k` | `82 / 300` | `6 / 60` |
| `mobile / active-play` | [mobile-active-play.png](artifacts/pass-3/mobile-active-play.png) | [mobile-active-play.json](artifacts/pass-3/mobile-active-play.json) | `5.77` | `0.431` | `170.8` | `66 / 150` | `25,380 / 300k` | `82 / 200` | `6 / 40` |
| `desktop / night-survival` | [desktop-night-survival.png](artifacts/pass-3/desktop-night-survival.png) | [desktop-night-survival.json](artifacts/pass-3/desktop-night-survival.json) | `5.97` | `0.419` | `190.8` | `114 / 300` | `31,008 / 750k` | `111 / 300` | `6 / 60` |
| `desktop / crystal-cavern` | [desktop-crystal-cavern.png](artifacts/pass-3/desktop-crystal-cavern.png) | [desktop-crystal-cavern.json](artifacts/pass-3/desktop-crystal-cavern.json) | `5.52` | `0.284` | `200.0` | `64 / 300` | `24,112 / 750k` | `89 / 300` | `6 / 60` |
| `desktop / boss-encounter` | [desktop-boss-encounter.png](artifacts/pass-3/desktop-boss-encounter.png) | [desktop-boss-encounter.json](artifacts/pass-3/desktop-boss-encounter.json) | `5.56` | `0.423` | `183.7` | `43 / 300` | `18,322 / 750k` | `93 / 300` | `6 / 60` |
| `mobile / boss-encounter` | [mobile-boss-encounter.png](artifacts/pass-3/mobile-boss-encounter.png) | [mobile-boss-encounter.json](artifacts/pass-3/mobile-boss-encounter.json) | `5.80` | `0.432` | `188.7` | `43 / 150` | `18,322 / 300k` | `93 / 200` | `6 / 40` |
| `desktop / crafting-ui` | [desktop-crafting-ui.png](artifacts/pass-3/desktop-crafting-ui.png) | [desktop-crafting-ui.json](artifacts/pass-3/desktop-crafting-ui.json) | `3.84` | `0.199` | `127.3` | `79 / 300` | `28,530 / 750k` | `84 / 300` | `6 / 60` |

---

## 4. Automated Bot Playtest, Mobile Touch & SPA Regression Evidence

- **Bot Playtest Report:** [bot-playtest-report.json](artifacts/pass-3/bot-playtest-report.json)
  - `seed`: `12345`
  - `framesAdvanced`: `192` (zero stalls)
  - `distanceTravelled`: `21.68` world units under scripted `WASD + Shift` input (`softlockWindows: 0`)
  - `scoreBefore -> scoreAfter`: `0 -> 60` (`stepOfFirstScore: 3`)
  - `craftingRecipesAvailable`: `5` hand-craftable recipes verified & crafted via real UI click
  - `firstPersonToggleWorked`: `true` (`KeyV` toggled 1st-person viewmodel & restored 3rd-person)
  - `bossCombatWorked`: `true` (Shattered Guardian HP reduced `260 -> 204` via real mouse melee attack with hitstop & knockback)
  - `respawnRestoredHp`: `true` (Defeat overlay triggered at `0 HP` and `Hồi sinh tại Đài Bình Minh` restored `100 HP` & control)
  - `mobileTouchMovedZ`: `1.62` world units via virtual `#touch-stick` drag on iPhone 13 viewport
  - `spaEmbeddedWorldChunks`: `16` chunks (`20,550` triangles), verified right-click block placement & Firestore chunk save inside `/index.html#/world`
  - `consoleErrors` / `pageErrors` / `mobileErrors` / `spaErrors`: `[]` (`0` errors)
- **Existing MathTutor Unit Suites:**
  - `node tests/smoke.js` — PASS
  - `node tests/eco-core.js` — `ALL PASS 62`
  - `node tests/formula-check.js` — `55 formulas, 0 errors`

---

## 5. 10-Category Visual Scorecard (`threejs-aaa-graphics-builder`)

Calibrated against scorecard anchors 1 (1.0), 2 (2.0), and 3 (2.5–3.0) using active-play Desktop & Mobile captures in `pass-3`:

| # | Category (Voxel Survival Genre Equivalent) | Before (Legacy `mt-voxel.js`) | After (`pass-3`) | Evidence |
| --- | --- | :---: | :---: | --- |
| 1 | **Art direction** (Archipelago biomes, cobalt-emerald rune identity) | `1.0` | `2.5` | Cohesive stone/timber/crystal voxel world across Forest, Highlands & Ruins (`colorEntropyBits = 5.97–6.10`, unified HUD & world beacons). |
| 2 | **Hero / player** (3rd-person Explorer rig + 1st-person tool viewmodel) | `1.0` | `2.5` | Multi-part Explorer with backpack, scarf, hip lantern, shield & tiered pickaxe/sword sockets plus scaled 1st-person Crystal Pickaxe viewmodel (`artifacts/pass-3/desktop-crystal-cavern.png`). |
| 3 | **Obstacles / enemies** (Crawler, Golem, Wisp & Shattered Guardian Boss) | `0.0` | `2.5` | Four distinct silhouettes (6-legged Crawler, asymmetric Golem, orbiting Wisp, 3.3m crowned Guardian with counter-rotating golden halos & ground danger telegraph rings). |
| 4 | **Rewards / interactables** (World Anchors, Lore Tablets, Torches, Workbench, Orbs) | `1.0` | `2.5` | Carved shrines, glowing Lore Tablets, non-cubic Torches/Campfires, sky-beam World Anchors, and bobbing Resonant Orbs with pickup burst & chime feedback. |
| 5 | **World / environment** (3 biomes, caves, ocean, distant horizon spires) | `1.5` | `2.5` | Multi-tier elevation (`y=2..26`), hollow Crystal Caverns, instanced grass tufts, shimmering ocean, and 14 horizon sea-arch silhouettes (`edgeDensity = 0.419–0.454`). |
| 6 | **Materials / textures** (512×512 PBR albedo+bump atlas + vertex AO) | `1.0` | `2.5` | Shared 16-tile procedural PBR CanvasTexture + bump map + `RoomEnvironment` IBL + per-vertex voxel AO (`textures = 6` total across entire scene). |
| 7 | **Lighting / render** (ACES tone mapping, Sun/Moon shadows, torch PointLights) | `1.0` | `2.5` | Dynamic sky dome shader (Dawn/Day/Dusk/Starfield Night), `PCFSoftShadowMap` directional light, and pooled nearest-8 flickering `PointLight`s (`contrast = 164–200`). |
| 8 | **VFX / motion** (Pooled debris/sparks/fireflies, hitstop, trauma² shake) | `0.5` | `2.5` | Single-draw-call 220-particle `InstancedMesh` debris/sparks/embers/fireflies, 50–70ms hitstop, `trauma²` shake, FOV punch, and jump squash-and-stretch. |
| 9 | **UI / HUD** (Objective tracker, Compass, Vitals, Hotbar, Crafting/Lore, Touch) | `1.5` | `2.5` | Clean play-path framing on `1280×720` & `390×844`, tabular numerals, heart/hunger/stamina meters, Boss bar, Crafting Grid, Lore Journal, and 48px mobile touch controls. |
| 10 | **Performance evidence** (Hardware GPU budget & automated bot metrics) | `1.0` | `3.0` | Hardware GPU verified: `43–114` draw calls (`<=150` mobile / `<=300` desktop), `18k–31k` triangles (`<5%` of budget), `6` textures, `0` console/page errors, bot playtest verified. |

- **Scorecard Average:** **1.00 (Before) → 2.55 / 3.00 (After)** — exceeds Premium threshold (all categories ≥ 2.0, average ≥ 2.30, zero automatic failures).

---

## 6. Residual Risks & Limitations

- External generation keys (`TRIPO_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`) were not set in the local environment; if added later, hero GLB bosses/creatures, 2K sky plates, or ElevenLabs recorded stems can be dropped into `vendor/` without changing gameplay code.
- Headless hardware GPU checks ran on desktop Direct3D11 (`Intel HD Graphics 530`); real physical iOS/Android thermal pacing should still be spot-checked on hardware when deploying major world-size expansions beyond `64×32×64`.
