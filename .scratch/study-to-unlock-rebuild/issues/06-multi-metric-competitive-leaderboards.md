# 06: Build Three-Tab Competitive Leaderboards and Next-20%-Tier Progression Bar

**What to build:** Deliver the responsive Multi-Metric Competitive **Leaderboard** view featuring accessible jelly-spring segmented switching across (a) **Perfection Leaderboard** (**Account Perfection Rate** & **Perfection Score**), (b) **Activity Leaderboard** (total **Qualifying Exams** completed & `10x` **Remedial Drills** cleared), and (c) **Exam High-Score Leaderboard** (filterable by individual **Mock Exam**, showing highest score, fastest time, and `100%` **Perfected Exam** badge), topped by a visual progression header showing the **Learner**'s exact distance to the next `20%` **Privilege Tier**.

**Blocked by:** 04: Build Exam Perfection Rate, Pending Weaknesses, and 10x Remedial Drill Loop, 05: Enforce 6-Tier 20%-Interval Privilege Gate, Tutorial Hub Lock, and QA Rate Simulator

**Status:** ready-for-agent

- [ ] **Perfection Leaderboard** ranks **Learners** by **Account Perfection Rate** (`%`) then **Perfection Score**, rendering **Privilege Tier** badges (`Tier 0..5`), `100%` **Legend Aura** styling, and caller rank highlight.
- [ ] **Activity Leaderboard** ranks **Learners** by total **Qualifying Exams** completed and `10x` **Remedial Drills** cleared with deterministic tie-breaking and class/school filter support.
- [ ] **Exam High-Score Leaderboard** lets **Learners** select any standard **Mock Exam** or **School Outline** test and ranks attempts by highest score (`0–10`), fastest completion time (`mm:ss`), and `100%` **Perfected Exam** status badge.
- [ ] The top progression banner displays current **Account Perfection Rate**, remaining percentage points to the next `20%` **Privilege Tier**, preview of the next tier's gameplay rewards, and a direct button to launch the next `10x` **Remedial Drill**.
- [ ] Automated tests verify sorting, tie-breaking, per-exam filtering, keyboard tab navigation, and responsive mobile/desktop rendering.
