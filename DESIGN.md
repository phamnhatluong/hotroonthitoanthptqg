---
name: MathTutor — Bàn Học Ôn Thi Toán THPT QG
description: Hệ thống thiết kế thống nhất cho MathTutor (ôn thi Toán THPT Quốc gia) gộp 3 không gian bàn học có thể tùy chỉnh tự do — Phiếu Thi & Đề Minh Họa (mặc định), Vở Ô Ly & Bút Highlight, và Bảng Từ & Phấn Màu — tối ưu cho học sinh lớp 12 học phiên ngắn trên điện thoại và đọc công thức KaTeX dài không mỏi mắt.
colors:
  cobalt-ink-primary: "#1E40AF"
  cobalt-ink-hover: "#1E3A8A"
  teal-highlight-secondary: "#0F5257"
  chalkboard-tertiary: "#1E3F35"
  exam-paper-canvas: "#F7F9FC"
  sheet-surface: "#FFFFFF"
  surface-tinted: "#EEF2F7"
  surface-recessed: "#E2E8F0"
  ink-primary: "#111827"
  ink-secondary: "#4B5563"
  ink-tertiary: "#64748B"
  dark-canvas: "#11141B"
  dark-surface: "#181C26"
  dark-elevated: "#212736"
  dark-ink: "#E8ECF4"
  dark-accent: "#60A5FA"
  semantic-good: "#15803D"
  semantic-warn: "#B45309"
  semantic-bad: "#B91C1C"
  highlight-mark: "#FEF08A"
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

## 2. Ba Không Gian Bàn Học Hợp Nhất (Người dùng tự do chuyển đổi)
Hệ thống gộp 3 phong cách có chủ đích qua biến `--font-display`, `--bg`, `--surface`, `--accent`, `--highlight-bg` và thuộc tính `data-study-style`:

1. **`phieu-thi` — Phiếu Thi & Đề Minh Họa (Mặc định):**
   - **Cảm hứng:** Tờ đề thi chuẩn Bộ GD&ĐT & bút bi xanh Thiên Long.
   - **Màu:** Nền giấy lạnh `#F7F9FC`, mặt phiếu `#FFFFFF`, mực `#111827`, nhấn bút bi `#1E40AF` (Dark: `#11141B` / `#181C26` / `#60A5FA`).
   - **Font:** `Source Serif 4` + `Be Vietnam Pro` + `JetBrains Mono` (chỉ cho đồng hồ và bảng số).
   - **Đặc trưng:** Ô chọn `A/B/C/D` kiểu phiếu tô trắc nghiệm thật.

2. **`vo-highlight` — Vở Ô Ly & Bút Highlight:**
   - **Cảm hứng:** Vở nháp ô ly ban ngày & bút nhớ dòng màu vàng.
   - **Màu:** Nền ngà dịu `#F6F6F2`, mặt giấy `#FFFFFF`, nhấn xanh cổ vịt trầm `#0F5257`, highlight `#FEF08A` (Dark: `#121617` / `#191F21` / `#5EEAD4`).
   - **Font:** `Newsreader` + `Be Vietnam Pro`.
   - **Đặc trưng:** Kẻ ngang vở ô ly `28px` (tắt được) và vệt highlight vàng nhạt khi đánh dấu câu xem lại hoặc bước giải.

3. **`bang-phan` — Bảng Từ & Phấn Màu:**
   - **Cảm hứng:** Bảng từ chống lóa lớp luyện thi buổi tối (`21h–23h`).
   - **Màu:** Sáng `#F2F4F3` / nhấn xanh rêu `#1E3F35` + phấn vàng `#B45309`; Tối `#0F1715` / `#16221F` / chữ phấn `#E6ECE8` / nhấn `#74C69D`.
   - **Font:** `Bricolage Grotesque` + `Be Vietnam Pro` + `JetBrains Mono`.
   - **Đặc trưng:** Khay phấn đầu bàn hiển thị đồng hồ và tiến độ phần thi.

Ngoài 3 không gian chính, học sinh vẫn có thể tùy chỉnh tự do màu chính/màu phụ chuẩn WCAG AA (`>= 4.5:1`) qua **Xưởng Giao Diện (`MTUserPalette`)**.
