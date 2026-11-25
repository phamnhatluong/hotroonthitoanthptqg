# 09: Upgrade Stylized PBR Voxel Graphics, Web Audio Soundscape, and Desktop/Mobile HUD

**What to build:** Elevate the **Knowledge Realm** presentation to the 10-category visual and audio target while staying strictly inside `60 FPS` browser render budgets: stylized procedural PBR block textures with vertex ambient occlusion and distance fog, dynamic sun/moon shadows, pooled flickering torch/crystal/portal lights, block-break/firefly/combat particle VFX, synthesized Web Audio sound effects and ambient loops (with credential probe fallback), and cohesive responsive HUD modals (Inventory, Crafting Grid, Lore Journal, Map Share, Settings) for both desktop Pointer-Lock and mobile touchscreens.

**Blocked by:** 08: Build 4-Chapter Chronicles of the Knowledge Realm Campaign, Tier 4 (64x64, Portals, Boss), and Tier 5 Hall of Fame

**Status:** ready-for-agent

- [ ] Asset credential probe runs safely without hardcoded keys and falls back seamlessly to procedural PBR voxel textures, multi-part Three.js character/boss rigs, and Web Audio API synthesized mining, placement, UI, ambience, and boss audio with a persistent mute control.
- [ ] Dynamic day/night sun and moon directional lighting, real-time shadows, pooled warm flickering point lights, and particle VFX render without exceeding target draw-call and triangle budgets on `64×64` worlds.
- [ ] Responsive HUD displays hotbar, Health/Hunger/Stamina gauges (in survival), active **Privilege Tier** badge, mini-compass/quest prompt, and keyboard/touch modals for Inventory, Crafting, Lore Journal, Map Publishing, and Pause/Settings.
- [ ] Mobile viewport (`390×844`) provides ergonomic virtual joystick, touch look, Jump/Break/Place/Fly action buttons, and zero overlapping HUD labels.
- [ ] Hardware-GPU canvas inspection confirms non-blank multi-biome visual metrics, `>= 55–60 FPS` performance budget compliance, and `prefers-reduced-motion` compliance.
