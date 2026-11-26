# Game Progress Notes — MathTutor Minecraft Resource-Pack & 4-Chapter Curriculum Upgrade

## Current Intent & Constraints
- **Goal:** Unified upgrade of MathTutor's 3D Voxel Game (`js/v-block-models.js`, `js/mt-voxel.js`, `js/v-world.js`, `js/mt-world-data.js`, `js/mt-world-audio.js`, `css/world-hud.css`, `world.html`) + live Firebase-backed Leaderboards & Additive Perfection Rate privileges (`js/mt-study-core.js`, `js/mt-curriculum.js`, `js/mt-persistence.js`, `js/v-leaderboards.js`, `firestore.rules`, `firestore.eco.rules`).
- **Critical Rules:**
  1. **Unrestricted Creativity:** NEVER lock or restrict building/mining in ANY unlocked chapter or dimension (`0%–19%` already has full survival/creative building; 20% Perfection Rate tiers grant *additive* privileges only!).
  2. **Exact Resource-Pack Textures:** Load relative `./assets/resourcepack/assets/minecraft/textures/...` into a padded `NearestFilter` + `SRGBColorSpace` WebGL Texture Atlas (`generateMipmaps = false`), biome-tint grayscale grass/foliage/water, slice vertical `.mcmeta` animation strips (`water_still`, `water_flow`, `fire_0`, `fire_1`, `seagrass`, `blast_furnace_front_on`), generate crisp Hotbar icons from loaded textures, and provide procedural canvas fallback if a PNG fails.
  3. **Dynamic Curriculum NPCs & End Crystals:** Read Grade 9, 10, 11, 12 topic lists dynamically from `js/mt-curriculum.js` (never hardcode counts!):
     - Ch.1 Overworld (`Khởi Nguyên | Lớp 9`) → 1 NPC per Grade 9 topic; unlock Ch.2 via full Grade 9 mock exam.
     - Ch.2 Nether (`Địa Ngục | Lớp 10`) → 1 Nether Scholar NPC per Grade 10 topic; unlock Ch.3 via full Grade 10 mock exam.
     - Ch.3 The End (`Vùng Tận Cùng | Lớp 11`) → 1 End Resident NPC per Grade 11 topic; unlock Ch.4 via full Grade 11 mock exam.
     - Ch.4 Ender Dragon (`Rồng Ender | Lớp 12 & THPTQG`) → 1 Obsidian Pillar + End Crystal per Grade 12 topic; shatter all crystals to drop Dragon shield, then pass THPTQG mock exam to defeat Dragon and earn the **Dragon Egg (`Trứng Rồng`)** for two-way Reality ↔ Minecraft travel.
  4. **Direct Live Firebase Leaderboards:** Remove all fake/offline sample rows; read/write directly against Firebase Firestore (`ecoPublic`, `studyPublic`, `examScores`, `publicUsers`) on `mathtutor-bb425`.
  5. **Asset Credential Probe:** `TRIPO_API_KEY=MISSING`, `GEMINI_API_KEY=MISSING`, `ELEVENLABS_API_KEY=MISSING` (verified via `probe_asset_credentials.sh`). Using all 124 loaded resource-pack PNGs + authored multi-part Three.js voxel rigs (NPCs, Ender Dragon, End Crystals, Dragon Egg) + Web Audio API dimension soundscapes.

## Milestones
- [x] M0: Audited Three.js skills, `cloud-config.js`, `firestore.rules`, `./assets/resourcepack/`, and ran `probe_asset_credentials.sh`.
- [x] M1: Live Firebase Leaderboards + Additive Perfection Rate Privileges + Dynamic Grade 9–12 Curriculum Catalog (`js/mt-study-core.js`, `js/mt-curriculum.js`, `js/mt-persistence.js`, `js/v-leaderboards.js`, `firestore.rules`).
- [x] M2: Minecraft Block Model Registry & Padded Animated Texture Atlas (`js/v-block-models.js` — 76 blocks, 124/124 PNGs verified zero-404).
- [x] M3: Authentic Minecraft Controls (Pointer Lock non-inverted in 1st & 3rd person, `Left Shift` true ledge-lock sneak, `Left Ctrl` sprint, `Space` double-tap flight, `F5` camera, `Middle-click` pick block, mobile touch controls) & High-Performance Chunk + Custom Model Renderer (`js/mt-voxel.js`).
- [x] M4: 4-Chapter Storyline, Dynamic Curriculum NPCs (`4, 8, 6`), Overworld Portal Sanctuary, Ender Dragon + Dynamic Grade 12 End Crystals (`8`) Boss Arena, Dragon Egg Epilogue & Vietnamese HUD (`js/mt-world-data.js`, `js/mt-world-audio.js`, `js/v-world.js`, `css/world-hud.css`, `world.html`).
- [x] M5: Automated TDD Tests (all 5 Node suites green), `npm run build` (`dist/` with `assets/`), Playwright Desktop + Mobile + SPA Firebase QA, and Three.js Canvas Inspector (`pass-4`).
