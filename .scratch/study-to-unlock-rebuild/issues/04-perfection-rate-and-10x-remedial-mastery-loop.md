# 04: Build Exam Perfection Rate, Pending Weaknesses, and 10x Remedial Drill Loop

**What to build:** Deliver the complete **Perfection Recovery** study loop: whenever a **Learner** misses any question in a **Qualifying Exam**, record its **Question Archetype** as a **Pending Weakness** tied to that exam, allow the **Learner** to launch a dedicated **Remedial Drill** requiring **10 correct answers** of fresh non-repeating questions of that exact **Question Archetype**, restore **Exam Perfection Rate** to `100%` (**Perfected Exam**) once all weaknesses on that exam are cleared, and compute live **Account Perfection Rate** (`0%–100%`) and **Perfection Score**.

**Blocked by:** 03: Wrap Verified Math Curriculum and Rebuild Study & Mock Exam Flow

**Status:** ready-for-agent

- [ ] Submitting a **Qualifying Exam** with wrong or imperfect items creates a **Pending Weakness** (`0/10`) for each missed **Question Archetype** on that exam and displays initial **Exam Perfection Rate** alongside one-click *"Khắc phục 10x"* actions.
- [ ] Launching a **Remedial Drill** serves fresh, numerically verified, non-repeating questions of the exact missed **Question Archetype** and increments progress (`1/10` through `10/10`) on each valid correct answer.
- [ ] Answering wrong during a **Remedial Drill** preserves existing `k/10` progress, resets consecutive accuracy streak to `0`, shows the full step-by-step solution, and serves a new problem instance of the same **Question Archetype**.
- [ ] Reaching `10/10` converts the **Pending Weakness** into a **Cleared Weakness**, updates the originating exam's **Exam Perfection Rate** (to `100%` when all its weaknesses are cleared), and recalculates **Account Perfection Rate** (5-exam campaign baseline) and **Perfection Score**.
- [ ] Automated tests across In-Memory and Local persistence adapters verify initial exam grading, `10x` recovery to `100%` **Exam Perfection Rate**, multi-exam **Account Perfection Rate** transitions (`0% -> 20% -> 40% -> 60% -> 80% -> 100%`), 6th-exam temporary rate dip and recovery, and idempotent reward ledger entries.
