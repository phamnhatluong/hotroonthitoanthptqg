# 03: Wrap Verified Math Curriculum and Rebuild Study & Mock Exam Flow

**What to build:** Encapsulate all verified parameterized math generators, Grades 9–12 zero-foundation **Lessons**, 55 verification-tagged **Formulas**, Casio calculator guides, and all 210 verbatim Trường THPT Nguyễn Du **School Outline** items behind `MathCurriculumModule`, and deliver the rebuilt **Lesson** reader, **Formula** bank, topic practice, **Mock Exam** composer, distraction-free timed exam runner, and step-by-step graded review experience without relying on global `fetch` interception.

**Blocked by:** 01: Prefactor Modular Workbench Shell and Dual-Adapter Persistence Seam (Expand)

**Status:** ready-for-agent

- [ ] **Learners** can browse and study all Grades 9–12 **Lessons** (rendering step-by-step `v2` zero-foundation blocks, Oxy/Oxyz figures, and KaTeX math) and filter the 55 **Formulas** with accurate verification badges (`numeric_checked`, `review_required`, `teacher_reviewed`).
- [ ] All 210 verbatim Trường THPT Nguyễn Du **School Outline** questions, original diagrams, answer keys, and parameterized sibling practice sets load and grade accurately.
- [ ] **Learners** can compose template or custom **Mock Exams**, sit them in distraction-free Focus Mode with timer and question-grid navigation, and submit for deterministic THPT 2025 grading across multiple-choice, 4-statement true/false (`0.1 / 0.25 / 0.5 / 1.0`), and numeric short-answer items.
- [ ] Graded **Exam Attempt** review displays raw score (`0–10`), elapsed duration, per-question correctness, mapped **Question Archetype**, and verified step-by-step solutions.
- [ ] Module-interface tests verify exam matrix generation, deterministic grading, non-empty explanations, and zero regression across verified math generators and **School Outline** items.
