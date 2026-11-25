# 07: Deliver Tier 2–3 Voxel Expansion (32x32), Visit Mode, Showcase Maps, Creative Flight, and Map Publishing

**What to build:** Unlock the mid-game creative and social progression of the **Knowledge Realm**: at `Tier 2` (`40%–59%`), expand the **Learner**'s **Personal Plot** concentrically to `32×32`, add mid-tier blocks/tools, and enable **Visit Mode** to explore bundled **Showcase Maps** and community **Published Maps** (read-only exploration + **Map Likes**); at `Tier 3` (`60%–79%`), unlock **Creative Flight** mode, decorative/emissive blocks, and compressed **Published Map** snapshot/code export, import, and Community Hub publishing.

**Blocked by:** 05: Enforce 6-Tier 20%-Interval Privilege Gate, Tutorial Hub Lock, and QA Rate Simulator

**Status:** ready-for-agent

- [ ] Reaching `Tier 2` (`40%–59%`) concentrically expands editable **Personal Plot** bounds from `16×16` to `32×32` without shifting existing coordinates and unlocks mid-tier building blocks and stone/iron tools.
- [ ] **Visit Mode** (`Tier 2+`) provides at least 3 built-in offline-capable **Showcase Maps** alongside community **Published Maps**, enforces strict read-only block protection while visiting, and lets visitors toggle one **Map Like** per map.
- [ ] Reaching `Tier 3` (`60%–79%`) unlocks **Creative Flight** (`F` key / mobile Fly button / double-Jump with smooth ascend & descend and zero fall damage) and decorative/emissive blocks within the **Personal Plot**.
- [ ] **Learners** at `Tier 3+` can publish their **Personal Plot** to the Community Hub and export/import versioned, compressed RLE + Base64URL map codes with checksum validation, while **Learners** below `60%` are blocked from publishing with a clear `10x` remedial CTA.
- [ ] Automated tests verify concentric `32×32` bounds, **Showcase Map** visiting and **Map Like** toggling at `50%`, **Creative Flight** physics, and lossless compressed map snapshot export/import at `70%`.
