# 10: Migrate Controlled AI Tutor, Browser Pose Proctoring, Community Forum/Chat, and Teacher Admin Suite

**What to build:** Migrate the remaining platform pillars onto the modular **Lively Math Workbench** shell behind clean interfaces so **Learners** can use the access-code-governed **AI Tutor** (with automatic numeric self-verification), sit strict proctored exams with privacy-first on-device pose detection, participate in the math-rendered community forum/chat, and spend **Perfect Points** / **World Materials** in the cosmetic shop, while **Teachers** manage class rosters, inspect **Exam Attempts** + **Pending Weaknesses** + **Proctor Signals**, export CSV reports, and moderate content.

**Blocked by:** 03: Wrap Verified Math Curriculum and Rebuild Study & Mock Exam Flow

**Status:** ready-for-agent

- [ ] **AI Tutor** enforces access-code/quota checks via the serverless proxy, renders step-by-step KaTeX explanations, and runs numeric verification checks with transparent disclaimers.
- [ ] Strict **Exam Attempt** proctoring records hash-chained focus/fullscreen/pose **Proctor Signals** locally on-device without transmitting raw exam webcam streams, and the standalone Cheat-Signal Analyzer remains operational for **Teachers**.
- [ ] Community Forum (math `$...$` rendering, image attachments, 1-level replies, likes) and public/1-on-1 Chat operate cleanly with Light/Dark Workbench styling and stay hidden during Focus Exam Mode.
- [ ] **Teacher** dashboard supports school/class filtering, student **Account Perfection Rate** & **Pending Weakness** inspection, advisory **Proctor Signal** review, CSV export, **AI Tutor** access code management, and forum/map report moderation.
- [ ] Automated browser tests with mocked external endpoints verify **AI Tutor**, **Proctor Signal** logging, cosmetic shop ledger rules, community posts, and **Teacher** CSV/moderation flows.
