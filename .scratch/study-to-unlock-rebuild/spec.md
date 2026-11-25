Status: ready-for-agent

# Full Technical Specification — MathTutor Study-to-Unlock Rebuild & Integrated Knowledge Realm

## Problem Statement

High-school **Learners** preparing for Vietnamese mathematics exams (Grades 9–12, school midterm outlines, and the national THPT QG exam) face two compounding problems in the current platform:

1. **Fragmented study-to-mastery loop and monolithic frontend debt:** The current web application loads 35 global script files, hijacks browser `fetch` calls to emulate an internal server, and splits exam attempts from skill mastery. When a **Learner** misses a question on a **Mock Exam**, that mistake is not bound to the exam's completion state, making it unclear what exact gap must be fixed to achieve true `100%` mastery of that exam.
2. **Disconnected gamification and inverted 3D camera feel:** Legacy progression used a permanent high-water rank over 34 static skills where `0%` already unlocked a `32×32` island, offering weak incentives to fix exam mistakes, only a single ranking view, and a 3D voxel camera suffering from inverted vertical mouse pitch (`fix đảo chuột`) where 1st-person and 3rd-person vertical look responded inconsistently.

**Teachers** and **Learners** need a cleanly architected, responsive Vietnamese learning workbench (`impeccable` + `lucian-uxui`) unified with a `20%`-interval **Privilege Tier** system where clearing `10x` **Remedial Drills** restores **Exam Perfection Rate** to `100%`, elevates **Account Perfection Rate** and **Leaderboard** standing, and progressively unlocks an open-world voxel **Knowledge Realm** (creative building, **Visit Mode**, **Creative Flight**, **Published Maps**, and the 4-chapter **Chronicles of the Knowledge Realm** campaign).

---

## Solution

Rebuild the MathTutor platform around **deep modules** with clean persistence **seams** while preserving 100% of verified mathematical content, zero-foundation **Lessons**, verification-tagged **Formulas**, and verbatim **School Outlines**:

1. **Cohesive "Lively Math Workbench" UI/UX Rebuild:** Re-architect navigation, layout, typography, dark/light theme parity, exam focus isolation, and interactive Lucian primitives so desktop and low-end mobile devices share a fast, accessible Vietnamese learning interface.
2. **Perfection Rate & 10x Remedial Mastery Loop:** Every missed **Question Archetype** in a **Qualifying Exam** creates a **Pending Weakness** attached to that exam. Completing a dedicated **Remedial Drill** of **10 correct fresh questions** of that exact **Question Archetype** converts it into a **Cleared Weakness**, restoring **Exam Perfection Rate** to `100%` (**Perfected Exam**) and updating **Account Perfection Rate** (`0%–100%`, 5-exam campaign baseline) and uncapped **Perfection Score**.
3. **Multi-Metric Competitive Leaderboards:** A 3-tab **Leaderboard** experience ranking **Learners** by (a) **Account Perfection Rate** & **Perfection Score**, (b) Total **Qualifying Exams** taken & `10x` **Remedial Drills** cleared, and (c) Per-Exam High Score, fastest time, and `100%` perfection badge, paired with a live progress bar to the next `20%` **Privilege Tier**.
4. **6-Tier `20%`-Interval Privilege Gatekeeper:** Enforce tangible capability unlocks at `0%–19%` (`Tier 0` **Tutorial Hub** preview only), `20%–39%` (`Tier 1` `16×16` **Personal Plot** + survival + Chapter 1), `40%–59%` (`Tier 2` **Visit Mode** + **Map Likes** + `32×32` plot + Chapter 2), `60%–79%` (`Tier 3` **Creative Flight** + emissive blocks + **Published Map** sharing + Chapter 3), `80%–99%` (`Tier 4` `64×64` plot + rare/VFX blocks + portals/signposts + Chapter 4 & **Guardian Boss**), and `100%` (`Tier 5` **Hall of Fame Monument** + all blueprints + **Legend Aura**).
5. **Polished Open-World Voxel Knowledge Realm & Fixed Camera Pitch:** Unify non-inverted vertical mouse look across 1st-person Pointer-Lock and 3rd-person orbit (with an optional *Invert Y* setting), enforce concentric non-destructive plot bounds, bundle offline-ready **Showcase Maps**, deliver stylized PBR voxel graphics and synthesized Web Audio at `60 FPS`, and expose deterministic QA hooks simulating Perfection Rates across all 6 tiers.

---

## User Stories

### Academic Core & Lively Math Workbench UX/UI
1. As a **Learner**, I want to sign in, accept transparent service terms, and normalize my name, class, and school once, so that my study history, **Leaderboards**, and **Knowledge Realm** identity stay consistent across sessions.
2. As a zero-foundation **Learner**, I want to study Grades 9–12 **Lessons** written in step-by-step Vietnamese with crisp KaTeX equations and interactive comprehension checks, so that I can rebuild my math fundamentals from scratch.
3. As a **Learner**, I want to search any **Lesson**, **Formula**, **Mock Exam**, or feature instantly via `Ctrl K` (with Vietnamese accent-insensitive matching), so that I can jump to study topics without hunting through menus.
4. As a **Learner**, I want every **Formula** in the reference bank to display its honest verification badge (`numeric_checked`, `review_required`, or `teacher_reviewed`), so that I know the exact review status of the material I study.
5. As a **Learner** at Trường THPT Nguyễn Du (or practicing midterm outlines), I want full access to all 210 verbatim **School Outline** questions, figures, and parameterized sibling practice questions, so that I can prepare accurately for school exams.
6. As a **Learner**, I want to compose custom or template-based **Mock Exams** balanced across THPT 2025 question formats (multiple-choice, 4-part true/false, numeric short-answer, and essay) and cognitive levels, so that my practice mirrors real exam blueprints.
7. As a **Learner** taking a timed **Mock Exam**, I want Focus Mode to hide global navigation, sidebars, and chat overlays automatically, so that I can concentrate without distractions on both mobile phones and desktops.
8. As a **Learner** on a budget smartphone, I want 44px touch targets, bottom-bar safe-area padding, and reduced blur overhead, so that studying and taking **Mock Exams** stays smooth and legible on small screens.
9. As a **Learner**, I want seamless Light and Dark themes with high-contrast math blocks and `prefers-reduced-motion` support, so that I can study comfortably day or night without eye strain.
10. As a **Learner**, I want to export and import my local study progress snapshot when working offline, so that I never lose my work on unauthenticated or single-device setups.

### Perfection Rate & 10x Remedial Mastery Engine
11. As a **Learner** who finishes a **Mock Exam**, I want to see my raw score (`0–10`), completion time, initial **Exam Perfection Rate**, and step-by-step solutions for every question, so that I understand both my grade and why each answer is right or wrong.
12. As a **Learner** who misses one or more questions of a **Question Archetype** in a **Qualifying Exam**, I want the platform to record a **Pending Weakness** tied specifically to that exam and **Question Archetype**, so that I have a concrete recovery checklist.
13. As a **Learner** viewing my exam summary or dashboard, I want to launch a dedicated **Remedial Drill** directly from any **Pending Weakness**, so that I can start fixing my mistake in one click.
14. As a **Learner** inside a **Remedial Drill**, I want to receive fresh, non-repeating, numerically verified questions of that exact **Question Archetype** until I achieve **10 correct answers**, so that I genuinely master the underlying pattern rather than memorizing one static question.
15. As a **Learner** who answers a question wrong during a **Remedial Drill**, I want my existing correct count (`k/10`) preserved while my consecutive accuracy streak resets and a full step-by-step explanation is shown before a new problem instance appears, so that I learn from the error without losing prior valid work.
16. As a **Learner** who completes `10/10` correct answers in a **Remedial Drill**, I want that **Pending Weakness** marked as a **Cleared Weakness** and the originating **Mock Exam**'s **Exam Perfection Rate** increased accordingly (reaching `100%` once all weaknesses on that exam are cleared), so that I can turn every imperfect exam into a **Perfected Exam**.
17. As a **Learner**, I want my **Account Perfection Rate** (`0%–100%`) calculated fairly across distinct **Qualifying Exams** with a five-exam campaign baseline, so that clearing `10x` drills on my first exam unlocks `20%` (`Tier 1`) while reaching `100%` (`Tier 5`) requires perfecting at least five distinct **Qualifying Exams**.
18. As a **Learner**, I want an uncapped **Perfection Score** combining my **Perfected Exams**, **Cleared Weaknesses**, exam high scores, and accuracy streaks, so that continuing to master additional exams beyond five keeps advancing my competitive rank.

### Multi-Metric Competitive Leaderboards
19. As a **Learner**, I want to switch smoothly between three **Leaderboard** tabs — **Perfection**, **Activity**, and **Exam High-Score** — using keyboard-accessible segmented controls, so that I can compare mastery accuracy, study effort, and single-exam speed.
20. As a **Learner** on the **Perfection Leaderboard**, I want rankings ordered by **Account Perfection Rate** (`%`) and broken by **Perfection Score**, with **Privilege Tier** crests and `100%` **Legend Aura** badges visible, so that top mastery stands out clearly.
21. As a **Learner** on the **Activity Leaderboard**, I want rankings ordered by total **Qualifying Exams** completed and `10x` **Remedial Drills** cleared, so that consistent hard work and mistake recovery are recognized alongside raw talent.
22. As a **Learner** on the **Exam High-Score Leaderboard**, I want to filter by any individual **Mock Exam** template or **School Outline** test to see highest score, fastest completion time, and `100%` **Perfected Exam** status per test, so that classmates can compete fairly on the exact same exam.
23. As a **Learner** viewing any **Leaderboard**, I want a prominent progression indicator showing my current **Account Perfection Rate**, how many percentage points remain to the next `20%` **Privilege Tier**, and a direct button to my highest-impact `10x` **Remedial Drill**, so that I always know how to unlock the next tier.

### Tiered 20%-Interval Privilege System (Study-to-Game Gatekeeper)
24. As a **Learner** at `Tier 0` (`0%–19%` **Account Perfection Rate**), I want access to walk around the central **Tutorial Hub** preview while sandbox building and survival remain locked with a friendly call-to-action banner linking directly to my **Qualifying Exams** and pending `10x` **Remedial Drills**, so that I see what awaits me at `20%` and know exactly how to unlock it.
25. As a **Learner** who reaches `Tier 1` (`20%–39%`), I want to unlock my playable `16×16` **Personal Plot**, basic blocks (`grass`, `dirt`, `wood`, `stone`), core survival mechanics (Health, Hunger, Stamina, Day/Night cycle, basic crafting), and **Chapter 1** of **Chronicles of the Knowledge Realm**, so that perfecting my first exam immediately rewards me with real gameplay.
26. As a **Learner** who reaches `Tier 2` (`40%–59%`), I want my **Personal Plot** expanded concentrically to `32×32`, mid-tier blocks and stone/iron tools unlocked, **Chapter 2** opened, and **Visit Mode** enabled so I can explore **Showcase Maps** and other players' **Published Maps** (read-only) and leave **Map Likes**.
27. As a **Learner** who reaches `Tier 3` (`60%–79%`), I want to unlock **Creative Flight** mode, decorative and emissive blocks, **Chapter 3**, and the ability to export/share my **Personal Plot** as a compressed **Published Map** snapshot or share code for others to visit.
28. As a **Learner** who reaches `Tier 4` (`80%–99%`), I want my **Personal Plot** expanded concentrically to `64×64`, rare crystal and particle-VFX blocks unlocked, interactive Signposts and Portals placeable on my custom map, and **Chapter 4** culminating in the **Guardian Boss** battle unlocked.
29. As a **Learner** who reaches `Tier 5` (`100%`), I want to place my personalized **Hall of Fame Monument** in the shared **Tutorial Hub**, unlock every structural blueprint, and display an exclusive **Legend Aura** on my profile and **Leaderboards**.
30. As a **Learner** whose **Account Perfection Rate** temporarily dips into a lower **Privilege Tier** after taking a new unperfected **Qualifying Exam**, I want all previously built blocks outside my current active plot radius preserved in a non-destructive read-only ring with a clear prompt to finish my new `10x` **Remedial Drill**, so that studying a hard new exam never destroys my creative builds.

### Open-World Voxel Gameplay, Camera Controls & Storyline
31. As a **Learner** playing on desktop with mouse and keyboard, I want pushing the mouse forward/upward to tilt my camera view **upward** toward the sky in both 1st-person Pointer-Lock and 3rd-person orbit (`fix đảo chuột`), so that camera aiming feels natural and consistent across perspectives.
32. As a **Learner** who prefers flight-sim-style inverted aiming, I want an explicit *"Đảo trục dọc chuột (Invert Y)"* toggle and sensitivity slider in the pause/settings modal, so that I can tailor camera controls to my habit.
33. As a **Learner** in the **Knowledge Realm**, I want responsive voxel raycast block highlighting, crack progression feedback, hitstop, subtle screenshake (respecting `prefers-reduced-motion`), and hotbar tool switching, so that mining, building, and combat feel tactile and responsive.
34. As a **Learner** progressing through **Chronicles of the Knowledge Realm**, I want an active quest tracker, directional mini-compass, lore journal, and ancient **World Anchors** whose restoration puzzles pull verified math challenges from my curriculum tier, so that narrative exploration and mathematical thinking reinforce one another.
35. As a **Learner** in **Visit Mode** (`Tier 2+`), I want a curated gallery of offline-capable **Showcase Maps** alongside community **Published Maps**, clear read-only indicators so I cannot accidentally grief visited worlds, interactive Signpost reading and Portal traversal, and a one-tap **Map Like** button.
36. As a **Learner** playing on a mobile touchscreen, I want a thumb-friendly virtual joystick, touch-drag camera look (obeying the same non-inverted vertical convention), dedicated Jump / Action / Place / Fly buttons, and touch-accessible Inventory, Crafting, and Pause modals.
37. As a **Learner**, I want stylized PBR voxel materials, dynamic sun/moon shadows, warm flickering torch and crystal lights, ambient fireflies/debris particles, and synthesized Web Audio sound effects with a mute toggle running smoothly within browser frame budgets.

### AI Tutor, Integrity Proctoring, Community & Teacher Administration
38. As a **Learner** with a valid access code, I want to ask the **AI Tutor** for step-by-step hints or concept explanations with automatic numeric self-verification, so that AI guidance stays pedagogically helpful and mathematically checked.
39. As a **Learner** sitting a strict **Mock Exam**, I want clear pre-exam consent before fullscreen lock and optional on-device pose monitoring (which never uploads raw webcam video), so that my privacy is protected while sitting proctored practice tests.
40. As a **Learner**, I want to participate in the math-rendered community forum and direct/room chat while earning cosmetic **Perfect Points** items that never create unfair academic advantages.
41. As a **Teacher**, I want to filter **Learners** by school and class, inspect **Exam Attempts**, **Exam Perfection Rates**, **Pending Weaknesses**, and advisory **Proctor Signals**, export CSV gradebooks, manage **AI Tutor** access codes, and moderate community posts.
42. As a QA engineer or developer, I want deterministic test hooks to simulate **Account Perfection Rates** at `10%, 30%, 50%, 70%, 90%, 100%`, inspect live 3D render budgets, and step simulation frames deterministically, so that every **Privilege Tier** and gameplay state can be verified automatically.

---

## Implementation Decisions

### 1. Deep Module Decomposition & Seam Placement
- The rebuilt platform is partitioned into seven core **deep modules** so callers and automated tests interact through narrow, stable **interfaces** rather than global `window.*` state or intercepted `fetch` requests:
  1. `MathCurriculumModule` (`local-substitutable`): encapsulates the seeded question database, 26 **Lessons** (including zero-foundation `v2` content), 55 verification-tagged **Formulas**, 210 verbatim **School Outline** items and images, parameterized verified generators, Oxy/Oxyz figure builders, THPT 2025 deterministic grading, and Casio guide steps.
  2. `PerfectionEngineModule` (`ports & adapters` over `ProgressPersistenceSeam`): owns **Exam Attempt** recording, **Qualifying Exam** validation, **Pending Weakness** creation, `10x` **Remedial Drill** progression, **Exam Perfection Rate**, **Account Perfection Rate**, **Perfection Score**, accuracy streaks, and idempotent **Perfect Points** / **World Materials** ledger updates.
  3. `PrivilegeGateModule` (`in-process`): pure, deterministic resolver mapping **Account Perfection Rate** (or QA simulation override) to an immutable `CapabilityGrant` and localized lock/CTA descriptors.
  4. `LeaderboardModule` (`ports & adapters` over `ProgressPersistenceSeam`): executes ranked queries and tie-breaking across the **Perfection**, **Activity**, and **Exam High-Score** boards plus next-`20%`-tier progress calculation.
  5. `RealmMapRepositoryModule` (`ports & adapters` over `RealmPersistenceSeam`): manages concentric **Personal Plot** persistence, RLE + Base64URL compressed **Published Map** snapshots, bundled **Showcase Maps**, **Map Likes**, and shared **Hall of Fame Monuments**.
  6. `VoxelRealmModule` (`in-process`): encapsulates the Three.js PBR chunk renderer, unified non-inverted camera controller, survival/flight/visit physics, **Chronicles of the Knowledge Realm** 4-chapter campaign & **Guardian Boss**, synthesized Web Audio, and HUD modals. Consumes `CapabilityGrant` values without any direct dependency on exam or persistence internals.
  7. `WorkbenchShellModule`: manages hash routing, authentication/onboarding gates, responsive desktop/mobile layout, `body.focus` exam isolation, and shared **Lively Math Workbench** (`impeccable` + `lucian-uxui`) UI primitives.
- Only **two external persistence seams** exist (`ProgressPersistenceSeam` and `RealmPersistenceSeam`), each justified by **three concrete adapters**: Browser Local Adapter (IndexedDB/`localStorage`), Cloud Firestore Adapter, and In-Memory Test Adapter. External network dependencies (**AI Tutor** proxy and media upload) sit behind narrow mockable ports.

### 2. Canonical Mastery & Perfection State Machine and Formulas
- **Qualifying Exam Gate:** An **Exam Attempt** qualifies when the **Mock Exam** has $N_e \ge 10$ questions (or is an official template / **School Outline** test), at least $50\%$ of items are answered, elapsed duration is $\ge 180\text{s}$ (unless flagged as deterministic test execution), and no severe teacher invalidation flag is set.
- **Pending Weakness & 10x Remedial Drill Contract:**
  ```ts
  // Decision-encoding domain shapes
  type WeaknessStatus = 'pending' | 'cleared';

  interface PendingWeakness {
    weaknessId: string;          // deterministic key: `${examKey}::${archetypeId}`
    examKey: string;             // distinct Mock Exam template or outline identifier
    archetypeId: string;         // exact Question Archetype (lesson/problemType or outline family)
    missedQuestionCount: number; // number of missed items of this archetype in the exam
    correctProgress: number;     // integer 0..10 (monotonic; cleared at 10)
    requiredCorrect: 10;
    status: WeaknessStatus;
    seenFingerprints: string[];  // prevents duplicate problem stems inside the 10x drill
    updatedAt: number;
  }
  ```
- **Grading & Recovery Rules:**
  - True/False 4-statement items follow official THPT 2025 scoring (`1` correct statement = `0.1`, `2` = `0.25`, `3` = `0.5`, `4` = `1.0` of item weight); any item scoring `< 100%` of its item weight in a **Qualifying Exam** is treated as imperfect for **Exam Perfection Rate** and contributes its **Question Archetype** to that exam's **Pending Weaknesses**.
  - Answering correctly in a **Remedial Drill** increments `correctProgress` by `1` (up to `10`) and increments `accuracyStreak`. Answering incorrectly preserves `correctProgress`, resets `accuracyStreak` to `0`, displays the verified step-by-step solution, and serves a fresh parameterized question of the same **Question Archetype**.
  - **Exam Perfection Rate:**
    $$\text{ExamPerfectionRate}(e) = \frac{C_e + \sum_{k \in \mathcal{K}_{\text{wrong}}(e)} w_{e,k} \cdot \mathbb{I}(\text{status}_{e,k} = \text{cleared})}{N_e} \times 100\%$$
  - **Account Perfection Rate (`0%–100%`):** Aggregated over distinct **Qualifying Exams** $\mathcal{E}_{\text{distinct}}$ with a minimum campaign denominator of $5$:
    $$\text{AccountPerfectionRate} = \text{round}_1\!\left(\frac{\sum_{e \in \mathcal{E}_{\text{distinct}}} \text{ExamPerfectionRate}(e)}{\max(|\mathcal{E}_{\text{distinct}}|,\; 5)}\right)$$
  - **Perfection Score:**
    $$\text{PerfectionScore} = 1000 \cdot |\mathcal{E}_{\text{perfected}}| + 150 \cdot N_{\text{drillsCleared}} + \sum_{e \in \mathcal{E}_{\text{distinct}}} \text{round}(10 \cdot \text{BestScore10}(e)) + 25 \cdot \min(S_{\text{bestAccuracyStreak}}, 100)$$

### 3. Six-Tier `20%`-Interval Privilege Specification
- `PrivilegeGateModule.resolveGrant(ratePct)` enforces the exact capability matrix below based on *current* **Account Perfection Rate**:
  ```ts
  interface CapabilityGrant {
    tier: 0 | 1 | 2 | 3 | 4 | 5;
    ratePct: number;
    sandboxUnlocked: boolean;              // Tier >= 1 (20%+)
    activePlotSize: 0 | 16 | 32 | 64;      // T0:0, T1:16, T2-T3:32, T4-T5:64
    canVisitMaps: boolean;                 // Tier >= 2 (40%+)
    canLikeMaps: boolean;                  // Tier >= 2 (40%+)
    canFlyCreative: boolean;               // Tier >= 3 (60%+)
    canPublishMap: boolean;                // Tier >= 3 (60%+)
    canUsePortalsAndSignposts: boolean;    // Tier >= 4 (80%+)
    maxStoryChapter: 0 | 1 | 2 | 3 | 4;    // T0:0, T1:1, T2:2, T3:3, T4-T5:4
    canFightGuardianBoss: boolean;         // Tier >= 4 (80%+)
    canPlaceHallOfFameMonument: boolean;   // Tier === 5 (100%)
    allBlueprintsUnlocked: boolean;        // Tier === 5 (100%)
    hasLegendAura: boolean;                // Tier === 5 (100%)
    unlockedBlockTiers: Array<'basic' | 'mid' | 'decorative_emissive' | 'rare_crystal_vfx'>;
    nextTierMinPct: number | null;         // 20, 40, 60, 80, 100, or null at 100%
    pctToNextTier: number;
  }
  ```
- **Concentric Non-Destructive Plot Geometry:** On the `64×64` world grid (`x, z ∈ [0..63]`, center `(32, 32)`):
  - `16×16` active zone = `[24..39] × [24..39]`
  - `32×32` active zone = `[16..47] × [16..47]`
  - `64×64` active zone = `[0..63] × [0..63]`
  - Placing or breaking blocks outside `activePlotSize` (or anywhere at `Tier 0`) is rejected cleanly with an inline HUD banner linking to the top pending `10x` **Remedial Drill**, while existing blocks outside a temporarily reduced radius remain visible and intact.

### 4. Multi-Metric Leaderboard Contracts
- **Tab A — Perfection Leaderboard:** Sorted by `accountPerfectionRate DESC`, `perfectionScore DESC`, `updatedAt ASC`. Displays rank badge, **Learner** identity (name, class, school, **Legend Aura** if `100%`), **Privilege Tier** pill, **Account Perfection Rate**, and **Perfection Score**.
- **Tab B — Activity Leaderboard:** Sorted by `(remedialDrillsCleared * 2 + qualifyingExamsCompleted) DESC`, `remedialDrillsCleared DESC`, `qualifyingExamsCompleted DESC`. Displays total **Qualifying Exams** completed, `10x` **Remedial Drills** cleared, and active study streak.
- **Tab C — Exam High-Score Leaderboard:** Filtered by a selectable `examKey` (defaulting to flagship THPT QG 90-minute template or Trường THPT Nguyễn Du midterm test). Sorted by `bestScore10 DESC`, `fastestDurationSec ASC`, `examPerfectionRate DESC`. Displays highest score (`0.00–10.00`), fastest completion time (`mm:ss`), and a `100% Hoàn hảo` badge when `examPerfectionRate === 100`.
- Above all three tabs sits the **Tier Progression Header** showing the **Learner**'s current **Privilege Tier**, progress bar across the current `20%` bracket, exact percentage needed for the next unlock, and upcoming gameplay reward preview.

### 5. Voxel Camera Fix (`fix đảo chuột`), Open-World Modes & 4-Chapter Storyline
- **Unified Non-Inverted Vertical Camera Convention:**
  - `lookElevation` $\in [-1.35, +1.35]\text{ rad}$ represents upward sightline angle (`> 0` = skyward, `< 0` = groundward).
  - For vertical pointer delta `movementY` (where moving mouse physically forward/up yields `movementY < 0`):
    `lookElevation = clamp(lookElevation + (-movementY) * verticalSensitivity * (invertY ? -1 : 1), minPitch, maxPitch)`.
  - In **1st-person** (`YXZ` Euler order): `camera.rotation.x = +lookElevation`.
  - In **3rd-person**: camera eye orbits behind the character at `eyeY = targetY - sin(lookElevation) * orbitDist` (clamped above solid terrain collision) and aims along `lookElevation` so `movementY < 0` tilts the sightline skyward identically in both views.
- **Modes & Serialization:**
  - `Creative Flight` (`Tier 3+`): toggled via `F` or double-Jump; disables gravity/fall damage, enables vertical ascend (`Space`) / descend (`Shift` or `C`) inside the **Personal Plot**.
  - `Published Map` (`Tier 3+`) & `Visit Mode` (`Tier 2+`): chunk deltas + Signpost text (sanitized plain Vietnamese, max 140 chars, no raw HTML) + Portal coordinate links serialize into a versioned RLE + Base64URL string with CRC32 checksum. At least **3 curated Showcase Maps** ship built-in so **Visit Mode** works immediately offline and in automated tests.
- **4-Chapter Narrative Campaign (*Chronicles of the Knowledge Realm*):**
  - **Chapter 1 (`Tier 1`, `20%+`) — *Bình Minh Trên Thung Lũng Nguyên Sinh*:** Gather basic timber/stone, craft first workbench & shelter torches, solve Algebra/Quadratic **World Anchor** #1.
  - **Chapter 2 (`Tier 2`, `40%+`) — *Những Nhịp Cầu Cao Nguyên Đá*:** Forge mid-tier tools, explore rocky highlands & ruins, unlock **Visit Mode** beacon, restore Coordinate Geometry / Trigonometry **World Anchor** #2.
  - **Chapter 3 (`Tier 3`, `60%+`) — *Tháp Quang Minh & Đôi Cánh Kiến Tạo*:** Harness **Creative Flight** and emissive crystal blocks to ascend sky ruins and restore Calculus / Derivative **World Anchor** #3.
  - **Chapter 4 (`Tier 4`, `80%+`) — *Lõi Tri Thức & Hộ Vệ Cổ Đại*:** Activate custom portals across `64×64` sanctum, solve Integral / Spatial Oxyz seal, and defeat the multi-phase **Guardian Boss** (*Hộ Vệ Hỗn Mang*). Reaching `100%` (`Tier 5`) unlocks the **Hall of Fame Monument** altar in the central **Tutorial Hub**.

### 6. UI/UX System ("The Lively Math Workbench") & Trust Boundaries
- Enforce `DESIGN.md` tokens across every rebuilt route: `Be Vietnam Pro` typography with `tabular-nums` on timers/scores/leaderboards, Cobalt `#2550D6` + Emerald `#0D8A72` palette, neutral shadows only, Lucide SVG icons (zero raw emoji icons in navigation/buttons), max 4 visible items per sidebar section, and full `prefers-reduced-motion` support.
- Preserve strict honesty commitments (`PRODUCT.md`): never invent fake student counts or unverified teacher approvals; never embed secret keys in client bundles; keep Cloud Firestore security rules synchronized with all 6 **Privilege Tiers** and ledger idempotency rules.

---

## Testing Decisions

### Philosophy: Test Behavior at the Highest Seam
- Good tests exercise **observable behavior through each deep module's external interface**, never internal helper functions, private SQL tables, or Three.js mesh internals. Internal refactors must not break passing tests.
- Prefer testing through the domain **module**'s **interface** backed by `InMemoryProgressAdapter` / `InMemoryRealmAdapter` for fast deterministic logic verification, paired with end-to-end Playwright browser tests across Desktop (`1280×800`) and Mobile (`390×844`) viewports for user-facing workflows and WebGL canvas verification.

### Modules Under Test
1. `MathCurriculumModule`:
   - Deterministic exam matrix composition, non-repeating `10x` remedial generation across all **Question Archetypes**, THPT 2025 `mcq`/`tf`/`short` grading accuracy, and preservation of all 210 Trường THPT Nguyễn Du **School Outline** items.
2. `PerfectionEngineModule`:
   - Full state lifecycle: **Qualifying Exam** submission → **Pending Weakness** creation → partial drill progress (`1/10..9/10`, wrong answer streak reset without losing `k/10` progress) → `10/10` **Cleared Weakness** → **Exam Perfection Rate** reaching `100%` → **Account Perfection Rate** (5-exam campaign baseline + 6th-exam dip & recovery) and **Perfection Score** calculation.
3. `PrivilegeGateModule`:
   - Exact capability grants and lock CTA generation at boundary values (`0%, 19.9%, 20%, 39.9%, 40%, 59.9%, 60%, 79.9%, 80%, 99.9%, 100%`) plus QA override simulation (`10%, 30%, 50%, 70%, 90%, 100%`).
4. `LeaderboardModule`:
   - Ordering, tie-breaking, school/class filtering, and per-exam filtering across **Perfection**, **Activity**, and **Exam High-Score** tabs.
5. `RealmMapRepositoryModule` & `VoxelRealmModule`:
   - Non-inverted mouse pitch verification (`movementY < 0` increases upward sightline in both 1st-person and 3rd-person; `invertY = true` flips it cleanly).
   - Concentric plot bounds (`0`, `16×16`, `32×32`, `64×64`), non-destructive outer-ring freeze on rate dip, RLE map snapshot round-trip, **Showcase Map** loading + **Map Like** gating, **Creative Flight** gating, 4-chapter quest + **Guardian Boss** progression, hardware-GPU non-blank canvas pixel inspection, and `60 FPS` draw-call/triangle budget checks.
6. Cloud Security Rules Sync:
   - Automated rule-oracle tests verifying that generated security rules match `PerfectionEngineModule` and `PrivilegeGateModule` constants (`>= 60%` to publish maps, `100%` for **Hall of Fame Monument**, idempotent ledger writes).

### Prior Art in Repository
- Existing Node domain & rule-sync tests (`npm run test:eco`), Playwright browser suites (`tests/`), and hardware-GPU Three.js canvas inspection & bot playtest scripts (`scripts/qa-world.mjs` + `npm run inspect:canvas`). Legacy tests targeting superseded shallow `2×5` Mastery Challenge internals will be **replaced** (not layered) by tests at the new deepened **interfaces**.

---

## Out of Scope

- Real-time synchronous multiplayer co-op inside the same voxel instance (visiting shared worlds uses asynchronous **Published Map** snapshots and **Map Likes**).
- Free-form unmoderated text chat inside 3D maps (Signposts use length-bounded, sanitized plain text with report capability).
- Server-authoritative exam re-grading via paid dedicated backend servers (the platform remains free-tier static + optional serverless AI/media endpoints, with transparent client-grading trust documentation).
- Paid microtransactions, loot boxes, or purchasing academic/leaderboard advantages with **Perfect Points** or **World Materials**.
- Fabricating testimonials, external school adoption metrics, or `teacher_reviewed` labels for items not yet reviewed by a human educator.

---

## Further Notes

- **Asset & Audio Fallback Continuity:** External asset generation credentials (`TRIPO_API_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`) are probed first during asset tasks; when absent, `VoxelRealmModule` uses rich procedural multi-part Three.js rigs, procedural PBR canvas textures, and Web Audio synthesized soundscapes with zero runtime degradation.
- **Migration Continuity:** Existing verified mathematical content and school outline assets are preserved intact throughout the expand–contract rebuild so **Learners** experience zero loss of study material.
