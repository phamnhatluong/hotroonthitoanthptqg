# 05: Enforce 6-Tier 20%-Interval Privilege Gate, Tutorial Hub Lock, and QA Rate Simulator

**What to build:** Connect `PrivilegeGateModule` to both the Web Workbench and the **Knowledge Realm** so **Learners** at `Tier 0` (`0%–19%`) are restricted to exploring the central **Tutorial Hub** preview with direct CTA banners linking to their pending `10x` **Remedial Drills**, while crossing `20%` (`Tier 1`) unlocks the playable `16×16` **Personal Plot**, basic blocks (`grass`, `dirt`, `wood`, `stone`), and core survival loop (Health, Hunger, Stamina, Day/Night cycle, crafting), complete with non-destructive plot freezing on temporary rate dips and deterministic QA hooks simulating `10%, 30%, 50%, 70%, 90%, 100%`.

**Blocked by:** 02: Fix Inverted Mouse Pitch and Unify 1st/3rd-Person Camera Controls, 04: Build Exam Perfection Rate, Pending Weaknesses, and 10x Remedial Drill Loop

**Status:** ready-for-agent

- [ ] At `0%–19%` (`Tier 0`), **Learners** can walk around the **Tutorial Hub** preview, cannot break/place sandbox blocks or enter survival combat, and see an actionable Vietnamese banner linking directly to their highest-impact `10x` **Remedial Drill** or **Qualifying Exam**.
- [ ] At `20%–39%` (`Tier 1`), **Learners** unlock their concentric `16×16` **Personal Plot**, basic blocks (`grass`, `dirt`, `wood`, `stone`), wood/stone tool progression, crafting workbench, Health/Hunger/Stamina survival stats, and Day/Night hostile creature spawning.
- [ ] Attempting any higher-tier action (`Visit Mode`, `Creative Flight`, `Published Map` sharing, outer plot ring building, locked block selection) displays a friendly lock state naming the required **Privilege Tier** (`40% / 60% / 80% / 100%`) and a direct CTA to pending `10x` **Remedial Drills**.
- [ ] If a **Learner**'s **Account Perfection Rate** temporarily drops into a lower **Privilege Tier**, previously placed blocks outside the active plot boundary remain intact and visible in a read-only frozen ring rather than being deleted.
- [ ] Deterministic dev/QA simulation hooks (`10%, 30%, 50%, 70%, 90%, 100%`) update `CapabilityGrant` live in both Web UI and 3D HUD without polluting cloud storage, verified by automated tests across all 6 tier thresholds.
