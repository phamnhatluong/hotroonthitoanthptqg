# Echoes of the Shattered Realm (MathTutor World) — Gameplay Design Artifacts

## 1. Design Brief (`threejs-gameplay-systems`)

- **Player Promise:** Survive, mine, craft, and build across a living three-biome floating voxel archipelago to relight three Ancient World Anchors and defeat the Shattered Guardian before darkness reclaims the realm.
- **Target Feeling:** Tactile, grounded voxel craftsmanship by day; tense, torch-lit expedition pressure by night and in crystal caverns; triumphant discovery as ancient monuments hum back to life.
- **Primary Verb:** **Mine & Place** (raycast voxel gathering, tool-tier breaking, block/torch/workbench/shelter placement).
- **Secondary Verbs:** **Craft** (hand-crafting anywhere + 3×3-tier Workbench upgrades), **Fight & Dodge** (melee combo swings with hitstop/knockback + sprint/jump evasion), **Explore & Attune** (reading Lore Tablets, activating Beacon Shrines, restoring World Anchors, toggling 1st/3rd-person camera).
- **5–30 Second Loop:** Spot a resource vein, lore tablet, or approaching threat → position and raycast-target → mine with the right tool tier (watching crack stages, stamina, and durability/hunger) or strike/kite an enemy between attacks → collect drops with pop/chime feedback → place blocks/torches to secure ground.
- **1–5 Minute Arc:** Daybreak gathering in the Emerald Forest → crafting a Workbench and Wood/Stone tools → pushing into the Rocky Highlands & Crystal Caverns for Iron and Crystal before sunset → lighting a Campfire/Torch perimeter to survive nocturnal Crawler/Golem waves → crafting Anchor Seals to restore the 3 World Anchors and summon the Final Guardian Boss.
- **Lose, Learn, and Restart:** Dropping to `0 HP` (from night/cave creatures, boss telegraphed slams, starvation, or void fall) triggers a clear defeat overlay explaining the cause of death, preserves world structures and lore progress, and offers a single-click respawn at the Dawn Shrine (or full run reset) in under 1 second.
- **Reward vs. Risk:** Venturing deeper into dark Crystal Caverns and Ancient Ruins or fighting through the night yields Iron, Crystal Shards, Lore Tablets, and Boss drops, while Hunger depletion, Stamina management, and nocturnal creature spawns punish unprepared sprinting without torches or rations.
- **Skill Expression (What a Better Player Does Differently):** Upgrades pickaxes in order (`Wood -> Stone -> Iron -> Crystal`) instead of slow-mining hard stone, places torches/campfires to create safe light bubbles that suppress spawns and boost regeneration, manages Stamina before night combat, reads enemy attack telegraphs to step out of Golem/Guardian slams, and uses 1st-person mode in tight caves and 3rd-person mode for arena awareness.
- **Communication of Next Decision:** Top-left active Chapter & Objective tracker + top-center compass bar with live directional bearings and distance markers to the nearest Shrine, World Anchor, Lore Tablet, Workbench, or Boss Altar + world-space beacon beams and pulsing raycast outlines.
- **Non-Goals for This Slice:** Infinite unbounded streaming worlds (uses a dense, multi-level `64×32×64` chunked island archipelago compatible with MathTutor's Firestore `4×4` chunk delta storage), real-time multiplayer PvP, or complex redstone logic circuits.

---

## 2. Core Loop Contract

> **Contract:** *Player **mines, crafts, and builds** (`LMB / RMB / C / 1-9`) to **upgrade gear, restore 3 Ancient World Anchors, and defeat the Shattered Guardian** (`Quest Tracker + Compass + Beacons`) while **Hunger decay, Stamina limits, cave darkness, and nocturnal creature waves** create escalating pressure; success grants **higher-tier tools, safe lit shelters, unlocked blueprints, lore chapters, and World Materials**, while failure causes **knockout at 0 HP with clear cause-of-death feedback and instant Shrine respawn/retry**.*

- **Verb mapped to real input:** `WASD` move, `Shift` sprint (drains Stamina), `Space` jump, `Left Click / Hold` mine block or swing weapon/tool, `Right Click` place selected block/torch/workbench or consume ration, `V` toggle First-Person / Third-Person view, `C` Crafting & Inventory modal, `J` Lore Journal, `E` interact with Shrine / Lore Tablet / World Anchor / NPC, `1–9` select hotbar slot, `Esc` Pause/Settings, plus full mobile touch virtual joystick + action buttons (`Mine`, `Place`, `Jump`, `Attack/Interact`, `Camera`, `Craft`).
- **Objective visible in world & HUD:** Active chapter step and progress counter (`e.g., 1/3 World Anchors Restored`) in top-left HUD, directional icons on the top-center Compass, and towering vertical light beams on unactivated Anchors/Shrines in 3D space.
- **Pressure inside first playable minute:** Daylight clock visibly advances toward dusk, Hunger ticks down with exertion, higher-tier ores reject bare hands (`Requires Wooden/Stone/Iron Pickaxe`), and cave/ruin guardians patrol key choke points.
- **Reward changes gameplay state:** Crafted pickaxes multiply mining speed (`1.8x → 2.8x → 4.2x → 6.5x`) and unlock harder ore tiers; torches/campfires physically illuminate chunks via dynamic `PointLight`s, suppress monster spawns, and accelerate HP recovery; Anchor restoration permanently calms local corruption and unlocks Chapter 5.
- **Failure teaches & retries fast:** Defeat screen states exact cause (`Defeated by Ruin Golem`, `Starvation`, `Shattered Guardian Slam`) with a survival tip and immediate `Respawn at Shrine` / `Retry Encounter` primary button.

---

## 3. Level & Encounter Plan ("Echoes of the Shattered Realm")

- **Spatial Format:** `64 × 32 × 64` chunked voxel island (`4 × 4` chunks of `16 × 16`, vertical range `y = 0..31`) divided into three distinct radial-angular biomes around the central Dawn Sanctuary, with a hollow underground **Crystal Cavern** network (`y = 1..6`) beneath the Highlands and Ruins:
  1. **Southwest / Center — Emerald Forest (`forest`):** Gentle rolling terraces (`y = 5..9`), dense oak & birch groves, berry bushes, **Dawn Shrine** (player start `[32.5, y, 35.5]`), **Whispering Monolith** (3m ahead — first landmark & tutorial beat), Elder Numeris & Luna.
  2. **Northwest / Northeast — Rocky Highlands (`highlands`):** Stepped crags and snow-dusted ridges (`y = 8..18`), exposed coal & iron seams, cave entrance archway leading down into glowing **Crystal Caverns**, **Highland World Anchor**, and Bran's Forge.
  3. **Southeast / South — Ancient Ruins (`ruins`):** Sunken stone colonnades, mossy obelisks, 6 **Lore Tablets** scattered across landmarks, **Forest & Ruin World Anchors**, Axiom's Observatory, and the **Shattered Altar Arena** (`8×8` obsidian-ringed boss platform).
- **Camera Visibility & Scale:**
  - **First-Person (`V`):** Eye height `1.62m`, crisp held 3D tool/block viewmodel in lower-right with mining/attack swing arcs, ideal for underground cave mining and precision building.
  - **Third-Person (`V`):** Over-shoulder spring-arm (`dist = 6.5..11m`, voxel wall collision pullback), full authored Explorer character silhouette (articulated torso, backpack, lantern belt, visor, swinging tool arm), ideal for reading enemy telegraphs and boss shockwaves.
- **Escalation & Pacing:**
  - **Ch. 1 (0:00–1:00):** Safe daylight in Emerald Forest → fell trees → craft Workbench & Wood Pickaxe → attune Dawn Monolith.
  - **Ch. 2 (1:00–2:30):** First dusk approaches → mine Stone & Coal → craft Torches, Campfire & Stone Cleaver → fend off Shadow Crawlers (`fast crouch-lunge telegraph`).
  - **Ch. 3 (2:30–4:00):** Descend into Crystal Caverns → place Torches for visibility → mine Iron & Crystal while evading Void Wisps → read Ancient Lore Tablets.
  - **Ch. 4 (4:00–5:30):** Craft 3 Anchor Seals at Workbench → battle Ruin Golems (`0.65s amber core charge + ground-ring telegraph before slam`) guarding the Highland & Ruin Anchors → restore all 3 World Anchors.
  - **Ch. 5 (Finale):** Activate the Shattered Altar → **Final Boss: The Shattered Guardian** (Phase 1: sweeping rune-blade & orbiting crystal shield; Phase 2 below 50% HP: telegraphed shockwave rings + Void Wisp summons + exposed core punish window) → Victory & Realm Restoration!
