# Dual-Adapter Persistence Seam for Static Offline and Cloud Deployment

Status: accepted

MathTutor must run both as a zero-server local browser experience (for offline learners, standalone study backups, and deterministic automated tests) and as a multi-user cloud platform with shared **Leaderboards**, **Published Maps**, and **Teacher** rosters. We define two narrow persistence seams (`ProgressPersistenceSeam` and `RealmPersistenceSeam`) satisfied by three concrete **Adapters**: a browser-local adapter, a Cloud Firestore adapter backed by declarative security rules, and an in-memory fake adapter for test suites.

## Considered Options

- **Cloud-only persistence (Firestore required for all features):** Rejected because budget mobile learners with unstable connectivity, local `.db` backup workflows, and headless test suites without external network credentials would break.
- **Custom backend server with server-side relational database:** Rejected because the platform commitment requires zero-cost static hosting plus lightweight serverless AI/media proxies without paid always-on database infrastructure.
- **Dual-adapter persistence seam (Chosen):** Domain **modules** (`PerfectionEngineModule`, `LeaderboardModule`, `RealmMapRepositoryModule`) own all validation, idempotency keys, and state transitions behind one **interface**, while storage **adapters** handle transport and atomic writes.

## Consequences

- Client-side exam grading cannot cryptographically prevent a technically sophisticated user from forging raw submission payloads without a server-side grading backend; Firestore security rules strictly enforce schema invariants, ledger idempotency, rate caps, and **Privilege Tier** thresholds (`>= 60%` to publish maps, `100%` for **Hall of Fame Monument**), and the UI states this trust boundary transparently.
- Every domain behavior and **Leaderboard** ranking rule is exercisable in milliseconds through the in-memory **adapter** at the domain **module**'s **interface**.
