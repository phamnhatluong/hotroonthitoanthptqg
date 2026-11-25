# Gate Privilege Tiers by Current Account Perfection Rate with Non-Destructive Downgrade

Status: accepted

Active **Privilege Tiers** (`Tier 0` through `Tier 5` at `20%` intervals) are resolved from a **Learner**'s *current* **Account Perfection Rate** (using a minimum five-exam campaign denominator) rather than the legacy permanent high-water `highestRank` flag. When taking a new unperfected **Qualifying Exam** temporarily lowers a **Learner**'s **Account Perfection Rate** into a lower **Privilege Tier**, previously placed voxel blocks, **Published Maps**, and **Hall of Fame Monuments** are preserved non-destructively while out-of-tier outer plot rings and modes (`Creative Flight`, map re-publishing) enter a read-only frozen state until the new **Pending Weaknesses** are cleared via `10x` **Remedial Drills**.

## Consequences

- Prevents single-exam gaming (one perfected exam reaches `20%` = `Tier 1`, five perfected exams reach `100%` = `Tier 5`) and keeps `10x` **Remedial Drills** meaningful throughout a **Learner**'s entire study journey.
- **Personal Plot** coordinates must be anchored concentrically around the realm center (`16×16` inside `32×32` inside `64×64`) so expanding or temporarily freezing plot rings never shifts or deletes existing coordinates.
