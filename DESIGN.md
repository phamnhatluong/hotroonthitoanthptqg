---
name: MathTutor
description: Interactive Vietnamese high-school math learning and THPT QG exam-prep platform combining lively Lucian motion craft with high-contrast academic clarity.
colors:
  cobalt-primary: "#2550D6"
  cobalt-hover: "#1D41B8"
  emerald-secondary: "#0D8A72"
  paper-canvas: "#F5F7FB"
  surface-white: "#FFFFFF"
  surface-tinted: "#EEF2F8"
  surface-recessed: "#E2E8F2"
  ink-primary: "#111827"
  ink-secondary: "#4B5565"
  ink-tertiary: "#5E6778"
  dark-canvas: "#0B0F1A"
  dark-surface: "#121826"
  dark-elevated: "#1A2234"
  dark-ink: "#F1F5F9"
  dark-accent: "#6D9BFF"
  semantic-good: "#0B7A59"
  semantic-warn: "#9A5300"
  semantic-bad: "#B4233E"
typography:
  display:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "clamp(1.55rem, 1.1rem + 2vw, 2.2rem)"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "clamp(1.15rem, 1rem + 0.7vw, 1.4rem)"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.024em"
  title:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "clamp(15px, 0.35vw + 14px, 16.5px)"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "-0.006em"
  label:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.06em"
  mono:
    fontFamily: "Courier New, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.95rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "10px"
  md: "13px"
  lg: "18px"
  xl: "24px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-primary}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-hover}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-secondary:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  card-default:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  badge-tag:
    backgroundColor: "{colors.surface-tinted}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: MathTutor

## Overview

**Creative North Star: "The Lively Math Workbench"**

MathTutor blends the tactile, responsive joy of Lucian UX/UI micro-interactions with the calm, legible precision required for reading Vietnamese mathematics, KaTeX equations, and timed THPT QG exam papers. Both light and dark themes share one unified token hierarchy (`--ux-*` mapped directly into `--bg`, `--surface`, `--ink`, `--accent`) so Learning, Exam Taking, AI Tutoring, Social Forum, Rewards, and Admin panels feel like one cohesive product rather than stitched sub-apps.

On desktop, translucent frosted framing and spring-guided selection feedback reward exploration; on mobile (375px+) and during strict timed exams (`body.focus`), decorative blur and floating overlays step aside immediately so budget student devices stay responsive and distraction-free.

**Key Characteristics:**
- Tactile Lucian interactive primitives (day–night toggle, `Ctrl K` search combobox, stacking swipeable toasts, jelly-spring segmented controls, floating-label auth forms, pointer-lit welcome CTA) anchored to one cobalt-and-emerald academic palette.
- High-contrast Vietnamese typography and isolated KaTeX display boxes across both light (`#F5F7FB`) and dark (`#0B0F1A`) modes.
- Role-chunked navigation (3 visible groups of 4 items + expandable secondary tools) and strict focus isolation during active exams.

## Colors

A crisp academic cobalt primary paired with emerald mastery accents on cool neutral paper (light) and deep slate obsidian (dark).

### Primary
- **Cobalt Primary** (`#2550D6` light / `#6D9BFF` dark): Primary CTAs, active navigation indicators, selected exam answers, focus rings, and links.
- **Cobalt Hover** (`#1D41B8` light / `#8EB2FF` dark): Hover and pressed emphasis for primary controls.

### Secondary
- **Emerald Mastery** (`#0D8A72` light / `#38BDF8` dark): Secondary progression gradient partner, verified solution confirmation, and mastery indicators.

### Neutral
- **Paper Canvas** (`#F5F7FB` light / `#0B0F1A` dark): Main viewport backdrop.
- **Surface White / Obsidian** (`#FFFFFF` light / `#121826` dark): Primary card, form, and sidebar container surface.
- **Surface Tinted** (`#EEF2F8` light / `#1A2234` dark): KaTeX display blocks, segmented tracks, table headers, and secondary hover fills.
- **Surface Recessed** (`#E2E8F2` light / `#242E44` dark): Progress bar tracks and subtle recessed states.
- **Ink Primary / Secondary / Tertiary** (`#111827` / `#4B5565` / `#5E6778` light; `#F1F5F9` / `rgba(241,245,249,.76)` / `rgba(241,245,249,.62)` dark): All three tiers meet WCAG AA ≥ 4.5:1 contrast on primary surfaces.

### Semantic
- **Good** (`#0B7A59` light / `#4ADE80` dark): Correct answers, verified badges, completed lessons.
- **Warn** (`#9A5300` light / `#FBBF24` dark): Flagged questions, unverified disclaimers, low-time notices.
- **Bad** (`#B4233E` light / `#FB7185` dark): Wrong answers, validation errors, destructive confirmations.

### Named Rules
**The Single Token Source Rule.** Every view stylesheet (`app.css`, `nd.css`, `eco.css`, `lucian.css`, `ui-upgrade.css`) consumes the shared `--bg`, `--surface`, `--ink`, `--accent`, and `--ux-*` variables—never hardcoded light-only backgrounds or uncoordinated accent hues.

**The Neutral Elevation Rule.** Shadows use neutral dark alphas (`rgba(15,23,42,...)` / `rgba(0,0,0,...)`), never zero-offset chromatic glow halos on dark backgrounds.

## Typography

**Display & Body Font:** Be Vietnam Pro (with Segoe UI, system-ui, Noto Sans, Arial fallbacks)
**Monospace / Casio LCD Font:** Courier New (with ui-monospace, monospace fallbacks)
**Math Equations:** KaTeX Computer Modern (`vendor/katex/katex.min.css`)

**Character:** Clean geometric Vietnamese sans-serif with tight display tracking (`-0.035em`), balanced headings (`text-wrap: balance`), and strict `tabular-nums` on every timer, score, KPI, and table column so KaTeX mathematical expressions stand out clearly.

### Hierarchy
- **Display** (`800`, `clamp(1.55rem, 1.1rem + 2vw, 2.2rem)`, `1.25`): Welcome hero heading.
- **Headline** (`700`, `clamp(1.15rem, 1rem + 0.7vw, 1.4rem)`, `1.25`): Section titles and lesson sections.
- **Title** (`700`, `1.05rem`, `1.3`): Card headings and question headers.
- **Body** (`400`, `clamp(15px, 0.35vw + 14px, 16.5px)`, `1.65`): Lesson prose, exam stems, forum posts (reading measure capped at `760px` via `.reading`).
- **Label** (`700`, `0.78rem`, `0.06em` uppercase): Sidebar section headers, table column headers, and mobile drawer group dividers.

## Layout

Responsive mobile-first app shell:
- **Mobile (`< 900px`)**: Sticky top bar (`60px`) with logo, `Ctrl K` search combobox, day–night switch, and account avatar; fixed bottom navigation bar (`64px`) with 4 core study destinations (`Trang chủ`, `Học`, `Luyện tập`, `Đề thi`) + `Thêm` grouped bottom sheet. Main container pads safely above bottom nav and device safe areas (`env(safe-area-inset-*)`).
- **Desktop (`≥ 900px`)**: Sticky collapsible left sidebar (`256px` expanded / `72px` icon rail) paired with sticky top bar and centered `max-width: 1240px` workspace (`28px` gutters).
- **Focus Exam Mode (`body.focus`)**: Hides sidebar, header, footer, bottom navigation, and floating chat FAB/mini-chat so only the sticky exam bar, question canvas, and question-grid panel remain visible.

## Elevation & Depth

Hybrid hairline-border + subtle neutral-shadow elevation. Cards sit cleanly with a `1px` border (`var(--line)`), soft top inner highlight in light mode, and elevated shadow only on interactive lift, dropdowns, modals, and floating toasts.

### Shadow Vocabulary
- **Subtle Surface (`--shadow-sm`)**: `0 1px 2px rgba(15,23,42,.05)` (light) / `0 1px 2px rgba(0,0,0,.42)` (dark) — resting cards and controls.
- **Interactive Lift (`--shadow`)**: `0 1px 2px rgba(15,23,42,.05), 0 10px 26px -12px rgba(15,23,42,.15)` — hovered cards and auth container.
- **Overlay (`--shadow-lg`)**: `0 18px 46px -16px rgba(15,23,42,.26)` — modals, sheets, search dropdown, popover menus, notification panel, and toast deck.

### Named Rules
**The Mobile Blur Budget Rule.** Heavy `backdrop-filter` glass stays on desktop shells (`≥ 900px`); on mobile (`< 900px`), bottom bars, exam bars, and backdrops fall back to crisp high-opacity surfaces to protect frame rates on low-end student phones.

## Shapes

Generous, friendly modern rounding across the hierarchy: `10px` (`--r-sm` compact buttons, alerts, blockquotes), `13px–14px` (inputs, standard buttons, question choices, segmented tracks), `18px` (`--r` standard cards), `24px` (welcome hero card, bottom sheets), and `999px` (pills, tags, badges, hero primary CTA).

## Components

### Buttons
- **Shape:** Gently rounded (`13px`), `44px` minimum touch target (`40px` compact `.btn.sm`), pill (`999px`) on hero primary CTA.
- **Primary:** Solid Cobalt Primary (`#2550D6`) fill, white ink, subtle top inset highlight, tactile spring active scale (`0.97`).
- **Secondary / Ghost / Semantic:** Neutral surface with `1px` hairline border (`var(--line-strong)`), hover tint (`var(--surface2)`), and soft semantic fills for `warn`, `bad`, and `good`.

### Inputs & Auth Forms
- **Style:** `1px` hairline border (`13px`–`14px` radius), white fill (light) / elevated slate `#1A2234` (dark), `3px` cobalt focus ring (`var(--focus)`).
- **Auth (`#403` / `#404` / `#401`):** Floating labels, animated eyelid password visibility toggle, field shake + red underline on error, live 4-segment password strength meter + bouncing rule checklist on registration, and official theme-adaptive Google button inside the same auth card.

### Navigation & Lucian Controls
- **Collapsible Sidebar (`#417`):** Smooth `0.34s` width transition, gliding active highlight pill, 3 groups of 4 visible links + collapsible `Mở rộng` drawer, and `32px` (44px hit-area) floating edge collapse button.
- **Search Combobox (`#429`):** Global `Ctrl K` / `⌘K` shortcut, Vietnamese accent-folded bold `<mark>` matches, arrow-key gliding selection pill.
- **Segmented Control (`#416`):** Recessed track with jelly-spring sliding surface thumb and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation.
- **Stacking Toasts (`#435`):** Up to 3 stacked cards, hover/focus fan-out with paused timers, horizontal swipe-to-dismiss, `Escape` dismissal, and countdown progress bar.
- **Empty States (`#440`):** Floating illustrated folder with sparkles paired with a contextual SVG badge matching the empty section.

## Do's and Don'ts

### Do:
- **Do** use `App.icon(...)` Lucide SVGs for every UI button and navigation icon—never raw Unicode emoji glyphs.
- **Do** hide all floating social widgets (`#mt-fab`, `.mini-chat`) whenever `body.focus` is active during timed exams.
- **Do** keep `prefers-reduced-motion: reduce` fallbacks on every Lucian spring and ambient animation.
- **Do** keep every sidebar group at ≤ 4 visible items and place secondary tools inside progressive disclosure.

### Don't:
- **Don't** apply un-scoped `.msg`, `nav`, or `[class*="card"]` rules that override sibling modules (`v-tutor` vs `mt-social`, or mobile `.bnav`).
- **Don't** hardcode light-only colors (`#fff`, `#f8fafc`, `#0f172a`) in shared stylesheets without `[data-theme="dark"]` counterparts.
- **Don't** add spinning RGB borders or zero-offset colored glows on buttons or cards.
- **Don't** force full `App.render()` or `location.reload()` after async background updates when in-place DOM updates preserve user scroll and focus.
