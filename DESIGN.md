---
name: MathTutor — Bàn Học Ôn Thi Toán THPT QG
description: Hệ thống thiết kế thống nhất cho MathTutor (ôn thi Toán THPT Quốc gia) gộp 4 không gian bàn học dịu mắt (tinh chỉnh theo ui-ux-pro-max Productivity & Eye Comfort) — Phiếu Thi (mặc định), Vở Highlight, Bảng Phấn, và Ngọc & Cam — tối ưu cho học sinh lớp 12 học phiên dài trên điện thoại và đọc công thức KaTeX không mỏi mắt.
colors:
  cobalt-ink-primary: "#1D4ED8"
  cobalt-ink-hover: "#1E40AF"
  teal-highlight-secondary: "#0F5E63"
  chalkboard-tertiary: "#1F4D3F"
  productivity-teal: "#0F766E"
  warm-action-orange: "#C2410C"
  exam-paper-canvas: "#F3F6FA"
  sheet-surface: "#FCFDFE"
  surface-tinted: "#EDF2F8"
  surface-recessed: "#E1E8F1"
  ink-primary: "#1A2233"
  ink-secondary: "#4A5568"
  ink-tertiary: "#5A667A"
  dark-canvas: "#10141C"
  dark-surface: "#171C27"
  dark-elevated: "#1F2633"
  dark-ink: "#E6EAF2"
  dark-accent: "#7AA7FF"
  semantic-good: "#15803D"
  semantic-warn: "#B45309"
  semantic-bad: "#B91C1C"
  highlight-mark: "#FEF3A0"
typography:
  display:
    fontFamily: "Source Serif 4, Newsreader, Bricolage Grotesque, Be Vietnam Pro, serif"
    fontSize: "clamp(1.5rem, 1.1rem + 1.8vw, 2.15rem)"
    fontWeight: 700
    lineHeight: 1.24
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Source Serif 4, Newsreader, Be Vietnam Pro, serif"
    fontSize: "clamp(1.15rem, 1rem + 0.65vw, 1.4rem)"
    fontWeight: 700
    lineHeight: 1.28
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "clamp(15px, 0.35vw + 14px, 16.5px)"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "-0.003em"
  label:
    fontFamily: "Be Vietnam Pro, Segoe UI, sans-serif"
    fontSize: "0.82rem"
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: "0.01em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.92rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  xl: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-ink-primary}"
    textColor: "{colors.sheet-surface}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.cobalt-ink-hover}"
    textColor: "{colors.sheet-surface}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-secondary:
    backgroundColor: "{colors.sheet-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  card-default:
    backgroundColor: "{colors.sheet-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "18px"
  input-field:
    backgroundColor: "{colors.sheet-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  badge-tag:
    backgroundColor: "{colors.surface-tinted}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: MathTutor — Bàn Học Ôn Thi Toán THPT QG

## 1. Triết lý "Bàn Học Tập Trung"
Khác với các trang luyện thi kiểu "cửa hàng" nhiều lớp × nhiều môn, banner và popup, MathTutor được thiết kế như một **bàn học yên tĩnh** cho học sinh lớp 12 ôn thi THPT Quốc gia:
- Một hành động chính rõ ràng trên mỗi màn hình.
- Phẳng, sắc nét bằng đường kẻ `1px` và độ chênh sắc độ bề mặt, không dùng bóng đổ đại trà hay đốm sáng trang trí.
- Mọi công thức Toán hiển thị bằng **KaTeX** đồng bộ cỡ chữ và font tiếng Việt (`Be Vietnam Pro` cho `\text{...}`), công thức dài tự cuộn ngang trong khối riêng không vỡ khung `375px`.

## 2. Bốn Không Gian Bàn Học Hợp Nhất (Tinh chỉnh dịu mắt bằng `ui-ux-pro-max`)
Hệ thống đồng bộ toàn bộ `--ux-*` của Lucian UX/UI lẫn `--bg`/`--surface`/`--accent`/`--accent2` qua `data-study-style`, giúp đọc đề dài không chói trắng hay xám đơn điệu:

1. **`phieu-thi` — Phiếu Thi & Đề Minh Họa (Mặc định):**
   - **Cảm hứng:** Tờ đề thi giấy xám xanh dịu mắt & bút bi xanh Cobalt kết hợp điểm nhấn cam ấm (`#C2410C`).
   - **Màu:** Sáng `#F3F6FA` / `#FCFDFE`, chữ `#1A2233` (muted `#4A5568`), nhấn `#1D4ED8`; Tối `#10141C` / `#171C27` / `#E6EAF2` / `#7AA7FF`.
   - **Font:** `Source Serif 4` + `Be Vietnam Pro` + `JetBrains Mono` (chỉ cho đồng hồ và bảng số).

2. **`vo-highlight` — Vở Ô Ly & Bút Highlight:**
   - **Cảm hứng:** Vở nháp giấy kem ấm & bút nhớ dòng vàng dịu (`#FEF3A0`).
   - **Màu:** Sáng `#F7F6F0` / `#FFFEFA`, nhấn xanh cổ vịt `#0F5E63`, nhấn phụ `#A16207`; Tối `#111617` / `#182022` / `#5EEAD4`.
   - **Font:** `Newsreader` + `Be Vietnam Pro`.

3. **`bang-phan` — Bảng Từ & Phấn Màu:**
   - **Cảm hứng:** Bảng từ xanh rêu chống lóa buổi tối & phấn vàng ochre.
   - **Màu:** Sáng `#EFF3F1` / `#FBFCFB`, nhấn `#1F4D3F` + `#B45309`; Tối `#0E1614` / `#15211E` / chữ phấn `#E6ECE8` / nhấn `#7FD1A8`.
   - **Font:** `Bricolage Grotesque` + `Be Vietnam Pro` + `JetBrains Mono`.

4. **`ngoc-cam` — Ngọc & Cam (Đề xuất bởi `ui-ux-pro-max` Productivity Teal + Action Orange):**
   - **Cảm hứng:** Không gian làm việc năng suất cao — nền bạc hà rất nhẹ giảm mỏi mắt, xanh ngọc tập trung (`#0F766E`) + cam hành động ấm (`#C2410C`).
   - **Màu:** Sáng `#F1F8F7` / `#FCFEFE`, chữ `#133B38`, nhấn `#0F766E` + `#C2410C`; Tối `#0C1716` / `#122220` / `#E3F2EF` / `#2DD4BF` + `#FB923C`.
   - **Font:** `Bricolage Grotesque` + `Be Vietnam Pro`.

Ngoài 4 không gian chính, học sinh vẫn có thể tùy chỉnh tự do màu chính/màu phụ chuẩn WCAG AA (`>= 4.5:1`) qua **Xưởng Giao Diện (`MTUserPalette`)** mà không bị style ghi đè.
