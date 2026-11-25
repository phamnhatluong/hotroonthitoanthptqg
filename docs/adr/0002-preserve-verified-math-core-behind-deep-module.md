# Preserve Verified Math Generators and School Outlines Behind a Single Curriculum Module

Status: accepted

During the full architectural rebuild, we will extract and encapsulate the existing verified parameterized math generators, the 696-item seeded bank, the Python-checked zero-foundation **Lessons**, the 55 verification-tagged **Formulas**, and the 210 verbatim Trường THPT Nguyễn Du **School Outline** items inside `MathCurriculumModule` rather than rewriting their mathematical generation logic from scratch. Callers interact exclusively through `MathCurriculumModule`'s typed **interface**, eliminating global `window.fetch('/api/...')` interception and multi-file monkey-patching.

## Consequences

- Zero regression risk to mathematically verified Vietnamese THPT question stems, step-by-step solutions, Oxy/Oxyz SVG figures, and verbatim school images.
- All legacy global coupling (`MTStatic`, `MTExt`, `MTND`, `static-boot` fetch hijacking) becomes private **implementation** hidden behind one **deep module** **seam**.
