# 01: Prefactor Modular Workbench Shell and Dual-Adapter Persistence Seam (Expand)

**What to build:** Stand up the new modular **Lively Math Workbench** application shell alongside the existing app (expand phase) so a **Learner** or **Teacher** can sign in, accept service terms, complete normalized profile setup (name, class, school), switch Light/Dark themes, search destinations via `Ctrl K`, navigate across desktop collapsible sidebar and mobile bottom navigation, and persist profile/session state seamlessly across Local, Cloud, and In-Memory storage adapters without breaking existing routes.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Desktop (`>= 900px`) collapsible sidebar (max 4 visible items per section with progressive disclosure) and mobile (`< 900px`) 4-item bottom navigation + grouped sheet render with full Light/Dark token parity and 44px minimum touch targets.
- [ ] Global `Ctrl K` Vietnamese accent-insensitive search combobox, theme switch, and stacking swipeable toast notifications operate with keyboard navigation and `prefers-reduced-motion` support.
- [ ] Authentication, service terms acceptance, and normalized profile onboarding (name, class, school; admin exemption) work end-to-end across Local, Cloud, and In-Memory persistence adapters.
- [ ] Focus Exam isolation mode hides global navigation, header/footer, and floating social widgets cleanly when toggled.
- [ ] Automated integration tests verify the persistence seam across In-Memory and Local adapters while existing smoke suites remain green.
