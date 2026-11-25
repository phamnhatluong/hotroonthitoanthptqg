# Game Progress — Echoes of the Shattered Realm (`MathTutor World`)

## Intent & Scope
Upgrade the existing `#/world` voxel island in MathTutor into a complete, polished **Three.js Voxel Survival & Story-Driven Adventure Game** (*"Echoes of the Shattered Realm / Tiếng Vọng Cõi Vỡ"*), orchestrating all `threejs-*` specialist skills while preserving 100% compatibility with MathTutor's zero-build static SPA architecture, Firestore chunk delta persistence, World Materials (`WM`) rewards, and existing tests.

## Key Architectural & Asset Decisions
1. **Asset Credential Probe (`probe_asset_credentials.sh`):**
   - `TRIPO_API_KEY=MISSING`
   - `GEMINI_API_KEY=MISSING`
   - `ELEVENLABS_API_KEY=MISSING`
   - **Action (per Requirement #5):** Proceed seamlessly with authored multi-part Three.js procedural character/creature/boss/monument models, procedural PBR 2D canvas block & sky textures (albedo + bump/roughness variation + vertex-color AO), and a full Web Audio API synthesized SFX & dynamic day/night/combat ambient audio engine (`js/mt-world-audio.js`).
2. **Project Compatibility Strategy:**
   - Keep root `package.json` CommonJS so existing Node tests (`tests/smoke.js`, `tests/eco-core.js`, `tests/formula-check.js`) and Vercel serverless functions (`api/*.js`) remain untouched.
   - Bundle Three.js (`^0.184.0`) + `RoomEnvironment` into `vendor/three/three.bundle.js` via `scripts/build-world.mjs` AND emit static production build into `dist/` via `npm run build`.
   - Maintain backward-compatible `MTWorldData` exports (`BLOCKS`, `SPECIAL`, `ORDER`, `IDX`, `encodeChunk`, `decodeChunk`, `NPCS`, `FRAGS`, `STORY`) and `window.__mtWorld = { eng, store }` while adding `window.__THREE_GAME_DIAGNOSTICS__` and `window.__THREE_GAME_TEST_HOOKS__` (`seed`, `setState`, `setPausedForScreenshot`, `setReducedMotion`, `hideDebugUi`).
   - Provide standalone/direct play entrypoint `world.html` (and `#/world` local sandbox/survival fallback when offline/unauthenticated) so both MathTutor SPA users and automated Playwright `inspect-threejs-canvas.mjs` / bot playtests enter active gameplay cleanly.

## Completed Work
- [x] Loaded all 9 `threejs-*` skills and required references (`evidence-manifest.md`, `visual-scorecard.md`, `technical-art.md`, `authoring-recipes.md`, `shader-cookbook.md`, `game-feel.md`, `genre-design.md`, `physics-engine-selection.md`, `ui-patterns.md`, `audio-workflows.md`, `debug-playbook.md`, `release-checks.md`, `playtest-bot.md`) and inspected calibration anchors `scene-1..3.jpg`.
- [x] Executed `probe_asset_credentials.sh` (`TRIPO_API_KEY=MISSING`, `GEMINI_API_KEY=MISSING`, `ELEVENLABS_API_KEY=MISSING`).
- [x] Authored `artifacts/design-brief.md` (Design Brief, Core Loop Contract, Level & Encounter Plan).

## Pending Tasks
- [ ] Finish `npm install` (`three`, `@playwright/test`, `pngjs`, `vite`) and verify Chromium availability.
- [ ] Upgrade `js/mt-world-data.js` with seeded RNG, 3 biomes (`forest`, `highlands`, `ruins`) + Crystal Caverns, ores/monuments/tablets/anchors, tool-tier progression, hand + workbench crafting recipes, survival rules, enemy/boss definitions, and 5-chapter *"Echoes of the Shattered Realm"* campaign.
- [ ] Build `js/mt-world-audio.js` (Web Audio API procedural SFX + day/night/cave/boss ambient & music loops, volume groups, pitch variance, hitstop ducking, gesture unlock).
- [ ] Upgrade `js/mt-voxel.js` to a full Three.js PBR voxel & entity engine (`MeshStandardMaterial` + `RoomEnvironment` PMREM + procedural canvas textures + per-vertex AO + greedy/culled chunk meshes + sun/moon shadow light + flickering torch/anchor point lights + authored multi-part Explorer, NPC, Crawler, Golem, Wisp, and Boss Guardian models + 1st/3rd person camera + viewmodel + hitstop + trauma shake + pooled particle VFX + test/diagnostic hooks).
- [ ] Upgrade `js/v-world.js`, `css/eco.css`, and create `world.html` with responsive Survival & Narrative HUD (hotbar, Health/Hunger/Stamina gauges, Day/Night dial, Compass/Objective bar, Quest tracker, Inventory/Crafting Grid, Lore Journal, Pause/Settings, Death/Victory screens, Desktop pointer-lock & Mobile touch controls).
- [ ] Run `npm run build`, local HTTP preview, `inspect-threejs-canvas.mjs --manifest artifacts/evidence.json`, `check_evidence.py`, automated bot playtest, existing unit tests, and compile `artifacts/final-evidence.md` with the 10-category Visual Scorecard.
