# MathTutor Study-to-Unlock Platform

MathTutor is a free Vietnamese high-school mathematics learning, exam-preparation, and open-world creative adventure platform where genuine academic mastery unlocks progressive privileges in a shared voxel realm.

## Actors & Academic Content

**Learner**:
A high-school student (Grades 9–12, from zero-foundation rebuilders to national exam candidates) who studies **Lessons**, takes **Mock Exams**, clears **Remedial Drills**, competes on **Leaderboards**, and explores the **Knowledge Realm**.
_Avoid_: User, client, customer, player

**Teacher**:
A verified educator or school administrator who monitors class rosters, reviews **Exam Attempts** and **Proctor Signals**, manages **AI Tutor** access quotas, and moderates community discussions.
_Avoid_: Moderator, superuser, staff

**Lesson**:
A structured unit of high-school mathematics instruction explaining concepts from zero foundation with step-by-step worked examples.
_Avoid_: Course, module, chapter

**Formula**:
A canonical mathematical identity or theorem tagged with an explicit verification state indicating whether it has been numerically checked, requires review, or is educator-verified.
_Avoid_: Rule, snippet, cheat-sheet item

**Question Archetype**:
A distinct mathematical problem pattern within a **Lesson** or **School Outline** capable of producing fresh, non-repeating problem instances testing the exact same underlying skill.
_Avoid_: Question type, skill ID, generator, topic tag

**School Outline**:
An authentic, school-issued collection of exam-prep questions (such as the 210-question Trường THPT Nguyễn Du outline) preserved verbatim alongside its answer key and **Question Archetypes**.
_Avoid_: Static bank, external pack

**Mock Exam**:
A timed, matrix-balanced assessment composed of multiple-choice, true-false, short-answer, or essay questions drawn from **Lessons** or a **School Outline**.
_Avoid_: Quiz, test paper, worksheet

**Qualifying Exam**:
A completed **Mock Exam** that meets minimum question count, completion ratio, duration, and integrity rules required to count toward **Account Perfection Rate**, **Privilege Tiers**, and **Leaderboards**.
_Avoid_: Valid test, ranked quiz

**Exam Attempt**:
A single timed sitting in which a **Learner** submits answers to a **Mock Exam**, yielding a raw score, completion time, integrity log, and any resulting **Pending Weaknesses**.
_Avoid_: Submission, session, run

**Proctor Signal**:
An advisory integrity observation recorded during a strict **Exam Attempt** (such as tab switching, fullscreen exit, or pose anomaly) presented to a **Teacher** as context rather than proof of misconduct.
_Avoid_: Cheat verdict, violation proof, ban trigger

**AI Tutor**:
A controlled, quota-governed pedagogical assistant that guides a **Learner** step by step and cross-checks mathematical claims without giving away unverified shortcuts.
_Avoid_: Chatbot, auto-solver

## User-Authored Study Materials & AI Exam Generation

**Uploaded Outline**:
A **Learner**- or **Teacher**-contributed pool of structured mathematics questions extracted from an uploaded document or pasted text, paired with an **Exam Matrix** for practice and mock-exam assembly.
_Avoid_: Custom bank, raw file, syllabus dump

**Exam Matrix**:
A structured assessment blueprint specifying curriculum topics, four cognitive levels (*Nhận biết*, *Thông hiểu*, *Vận dụng*, *Vận dụng cao*), THPT 2025 question formats, item counts, point weights, and exam duration.
_Avoid_: Config JSON, weight array, raw table

**Uploaded Exam**:
A complete, self-contained **Mock Exam** parsed from a **Learner**- or **Teacher**-supplied exam paper with answer keys and optional step-by-step solutions, supporting timed **Exam Attempts** and unlimited retakes.
_Avoid_: Imported paper, external quiz

**AI-Generated Exam**:
A fresh, structurally isomorphic **Mock Exam** synthesized by the **AI Tutor** from an **Uploaded Outline**, **Uploaded Exam**, or **School Outline** and its **Exam Matrix**, validated for schema and math syntax before entering the **Learner**'s library.
_Avoid_: Random clone, unverified draft

## Perfection & Mastery Recovery

**Pending Weakness**:
An unresolved mastery gap attached to a specific **Mock Exam** whenever a **Learner** misses one or more questions of a **Question Archetype** during an **Exam Attempt**.
_Avoid_: Error log, failed skill, penalty

**Remedial Drill**:
A focused recovery exercise tied to a **Pending Weakness** in which a **Learner** must correctly answer 10 fresh questions of that exact **Question Archetype** to clear the mistake.
_Avoid_: Mastery Challenge, retry quiz, punishment round

**Cleared Weakness**:
A formerly **Pending Weakness** whose 10-question **Remedial Drill** has been completed, restoring credit for that **Question Archetype** toward the originating **Mock Exam**'s perfection.
_Avoid_: Forgiven error, deleted mistake

**Exam Perfection Rate**:
The mastery percentage (`0%–100%`) of an individual **Mock Exam** for a **Learner**, starting from initial accuracy and rising to `100%` once every **Pending Weakness** on that **Mock Exam** becomes a **Cleared Weakness**.
_Avoid_: Exam score, raw percentage, test grade

**Perfected Exam**:
A **Qualifying Exam** whose **Exam Perfection Rate** has reached `100%`, either through a flawless initial **Exam Attempt** or by turning every **Pending Weakness** into a **Cleared Weakness**.
_Avoid_: Passed exam, aced test

**Account Perfection Rate**:
A **Learner**'s overall mastery percentage (`0%–100%`) computed across their **Qualifying Exams** against a minimum five-exam campaign baseline, directly governing their active **Privilege Tier**.
_Avoid_: Global PR, XP bar, completion level

**Perfection Score**:
A cumulative, uncapped competitive point total reflecting a **Learner**'s **Perfected Exams**, **Cleared Weaknesses**, exam high scores, and consecutive accuracy streaks.
_Avoid_: Perfect Points, wallet balance, raw score

**Perfect Points**:
A non-competitive academic reward currency earned from valid study milestones and spent exclusively on profile or cosmetic items without granting academic or **Leaderboard** advantages.
_Avoid_: Perfection Score, XP, coins

**World Materials**:
An in-world resource currency earned through exploration and quests inside the **Knowledge Realm**, used for cosmetic blueprints and realm crafting.
_Avoid_: Gems, blocks, Perfect Points

## Competition & Tiered Privileges

**Leaderboard**:
A multi-metric competitive ranking board comparing **Learners** across three distinct lenses: **Perfection Leaderboard**, **Activity Leaderboard**, and **Exam High-Score Leaderboard**.
_Avoid_: Scoreboard, hall of fame, arena table

**Privilege Tier**:
One of six `20%`-interval capability milestones (`Tier 0` at `0%–19%` through `Tier 5` at `100%`) determined by a **Learner**'s current **Account Perfection Rate** that gates gameplay modes, **Personal Plot** size, block tiers, and story progression.
_Avoid_: Rank, VIP level, player level, `highestRank`

**Legend Aura**:
The exclusive visual distinction and **Leaderboard** crest granted to a **Learner** who holds `Tier 5` (`100%` **Account Perfection Rate**).
_Avoid_: Rainbow frame, VIP badge

## Knowledge Realm (Open-World Voxel Adventure)

**Knowledge Realm**:
The integrated open-world 3D voxel adventure where **Learners** survive, craft, build on their **Personal Plot**, visit shared creations, and play through **Chronicles of the Knowledge Realm** according to their **Privilege Tier**.
_Avoid_: Minigame, sandbox tab, island viewer

**Tutorial Hub**:
The central welcome sanctuary of the **Knowledge Realm**, accessible at `Tier 0` (`0%–19%`) as a read-only preview that guides **Learners** back to **Qualifying Exams** and **Remedial Drills** to unlock full play.
_Avoid_: Lobby, waiting room, demo map

**Personal Plot**:
A **Learner**'s private buildable voxel territory whose active editable footprint scales concentrically with their **Privilege Tier** (`Locked` at `Tier 0`, `16×16` at `Tier 1`, `32×32` at `Tier 2–3`, and `64×64` at `Tier 4–5`).
_Avoid_: Personal island, chunk, world slot

**Visit Mode**:
A read-only exploration mode unlocked at `Tier 2` (`40%–59%`) allowing a **Learner** to walk through **Published Maps** and **Showcase Maps**, read signposts, traverse portals, and leave **Map Likes**.
_Avoid_: Spectator mode, co-op mode

**Creative Flight**:
An aerial building movement mode unlocked at `Tier 3` (`60%–79%`) enabling unrestricted three-dimensional positioning and rapid construction within a **Learner**'s **Personal Plot**.
_Avoid_: Noclip, god mode, cheat fly

**Published Map**:
A shareable, versioned snapshot of a **Learner**'s **Personal Plot** (unlocked for publishing at `Tier 3`, `60%–79%`) that other **Learners** can explore in **Visit Mode** via the community directory or a share code.
_Avoid_: Public world, save file, export blob

**Showcase Map**:
A curated, pre-built voxel creation bundled with the platform so **Learners** at `Tier 2` (`40%+`) always have inspiring worlds to explore in **Visit Mode**, even when offline.
_Avoid_: Bot map, template island, mock world

**Map Like**:
A single endorsement given by a **Learner** at `Tier 2+` while visiting a **Published Map** or **Showcase Map**.
_Avoid_: Upvote, star rating

**Chronicles of the Knowledge Realm**:
The four-chapter narrative campaign woven across the biomes of the **Knowledge Realm**, unlocking chapter by chapter from `Tier 1` (`Chapter 1`) through `Tier 4` (`Chapter 4` and the **Guardian Boss**).
_Avoid_: THE LOST EQUATION, Echoes of the Shattered Realm, side quests

**World Anchor**:
An ancient monument or beacon shrine discovered during **Chronicles of the Knowledge Realm** that requires solving verified mathematics trials and crafting key items to restore realm stability.
_Avoid_: Checkpoint, NPC tower, quest flag

**Guardian Boss**:
The culminating adversary at the climax of Chapter 4 of **Chronicles of the Knowledge Realm**, accessible once a **Learner** reaches `Tier 4` (`80%–99%`).
_Avoid_: Final monster, raid boss

**Hall of Fame Monument**:
A permanent commemorative structure placed inside the shared **Tutorial Hub** by a **Learner** who achieves `Tier 5` (`100%` **Account Perfection Rate**).
_Avoid_: Trophy statue, leaderboard pedestal
