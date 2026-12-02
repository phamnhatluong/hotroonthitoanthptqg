---
name: MathTutor — Phong Cách Học Đường
description: Vietnamese THPT high-school campus & math notebook design system ("Sổ Ô Ly & Bảng Xanh Phấn Trắng") pairing warm cream graph paper, classroom chalkboard green, ballpoint blue, and textbook serif headings with tactile micro-interactions.
colors:
  chalkboard-primary: "#1B5E43"
  chalkboard-hover: "#134631"
  ballpoint-secondary: "#1D4ED8"
  notebook-canvas: "#F7F8F5"
  exam-paper: "#FFFFFF"
  surface-tinted: "#EDF2EE"
  surface-recessed: "#E1E9E3"
  ink-primary: "#1C2421"
  ink-secondary: "#4A5550"
  ink-tertiary: "#5F6B65"
  dark-canvas: "#0F1915"
  dark-surface: "#16241E"
  dark-elevated: "#1E3028"
  dark-ink: "#F4F6F0"
  dark-accent: "#6EE7B7"
  semantic-good: "#0B7A59"
  semantic-warn: "#B45309"
  semantic-bad: "#BE123C"
  chalk-tray-wood: "#8B5E34"
typography:
  display:
    fontFamily: "Lora, Times New Roman, Noto Serif, Be Vietnam Pro, serif"
    fontSize: "clamp(1.55rem, 1.1rem + 2vw, 2.2rem)"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Lora, Times New Roman, Noto Serif, Be Vietnam Pro, serif"
    fontSize: "clamp(1.15rem, 1rem + 0.7vw, 1.45rem)"
    fontWeight: 700
    lineHeight: 1.28
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
    lineHeight: 1.32
    letterSpacing: "-0.012em"
  body:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "clamp(15px, 0.35vw + 14px, 16.5px)"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "-0.004em"
  label:
    fontFamily: "Be Vietnam Pro, Segoe UI, ui-sans-serif, system-ui, -apple-system, Noto Sans, Arial, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.06em"
  mono:
    fontFamily: "Courier New, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.95rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.chalkboard-primary}"
    textColor: "{colors.exam-paper}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-primary-hover:
    backgroundColor: "{colors.chalkboard-hover}"
    textColor: "{colors.exam-paper}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  button-secondary:
    backgroundColor: "{colors.exam-paper}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "9px 16px"
  card-default:
    backgroundColor: "{colors.exam-paper}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.exam-paper}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  badge-tag:
    backgroundColor: "{colors.surface-tinted}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: MathTutor — Phong Cách Học Đường

## Overview

**Creative North Star: "Sổ Ô Ly & Bảng Xanh Phấn Trắng" (Vietnamese THPT Campus Edition)**

MathTutor mang không khí lớp học cấp 3 Việt Nam quen thuộc — trang giấy vở ô ly kem ấm dịu mắt, bảng xanh phấn trắng kèm gờ gỗ để phấn, mực bút bi xanh và con dấu chấm điểm đỏ — kết hợp với độ chính xác cao khi hiển thị công thức Toán KaTeX và đề thi chuẩn THPT Quốc gia. Mọi phân khu (Trang chủ, Chương trình học, Phòng thi, Kho đề cương, Gia sư AI, Phòng tự học nhóm, Diễn đàn trường, Bảng vàng thi đua) dùng chung một hệ biến màu duy nhất (`--ux-*` ánh xạ thẳng sang `--bg`, `--surface`, `--ink`, `--accent`).

## Colors

### Primary & Secondary
- **Bảng Xanh Lớp Học (`#1B5E43` sáng / `#6EE7B7` tối)**: Hành động chính, mục đang chọn trên thanh mục lục, đáp án đang tô, vòng focus bàn phím.
- **Mực Bút Bi Xanh (`#1D4ED8` sáng / `#93C5FD` tối)**: Nhấn phụ cho công thức, số thứ tự bước giải và huy hiệu chuyên đề.

### Neutral Surfaces (Giấy Vở & Bảng Đêm Tự Học)
- **Giấy Vở Kẻ Ngang (`#F7F8F5` sáng / `#0F1915` tối)**: Nền trang chính kèm dòng kẻ ngang 28px siêu mảnh, chống mỏi mắt khi ôn luyện dài giờ.
- **Giấy Thi Phách (`#FFFFFF` sáng / `#16241E` tối)**: Bề mặt thẻ bài tập, phiếu trả lời, thanh mục lục và hộp thoại.
- **Lề Vở Nhạt (`#EDF2EE` sáng / `#1E3028` tối)**: Hộp công thức đóng khung, thanh tab phân đoạn và đầu bảng.
- **Mực Chữ Chính / Phụ (`#1C2421` & `#4A5550` sáng; `#F4F6F0` & `#B5C4BC` tối)**: Đạt tương phản WCAG AA/AAA trên mọi bề mặt giấy và bảng.

### Semantic (Mực Chấm Bài & Phấn Màu)
- **Đạt / Chính xác (`#0B7A59` sáng / `#4ADE80` tối)**: Đáp án đúng, lời giải đã kiểm chứng, hoàn thành bài học.
- **Phấn Vàng / Lưu ý (`#B45309` sáng / `#FCD34D` tối)**: Câu đánh dấu xem lại, ghim bảng tin, huy chương Bảng Vàng.
- **Mực Đỏ Chấm Bài (`#BE123C` sáng / `#FDA4AF` tối)**: Báo sai, cảnh báo hạn giờ và con dấu điểm.

## Typography

- **Tiêu đề Sách Giáo Khoa (`h1`, `h2`):** `Lora` (serif tiếng Việt học thuật, gợi cảm giác chương mục sách giáo khoa Toán THPT) kết hợp `Be Vietnam Pro` dự phòng.
- **Nội dung, Đề bài & Điều khiển:** `Be Vietnam Pro` rõ nét, dễ đọc trên cả điện thoại phổ thông, đi cùng `tabular-nums` cho mọi bộ đếm giờ, điểm số và bảng xếp hạng.
- **Mã phòng, Phím Casio & Nhãn phách:** `Courier New` monospace.
- **Công thức Toán:** `KaTeX` đặt trong khung công thức vở ghi (`--surface2`) có viền nét đứt mảnh học thuật.

## Tactile Campus Motifs & Rules

1. **Bảng Xanh Lớp Học (`.hello.u425-cd`):** Bảng xanh trầm có thanh tiêu đề lớp học (`SỔ ĐẦU BÀI · NĂM HỌC 2026–2027`) và gờ gỗ để phấn phía dưới (`#8B5E34`), chữ phấn trắng kem rõ nét.
2. **Phiếu Bài Tập & Tô Trắc Nghiệm (`.qwrap`, `.opt`):** Phần đầu câu hỏi đóng vai trò dòng tiêu đề phiếu bài tập; các lựa chọn A/B/C/D mô phỏng ô tô trắc nghiệm tròn rõ ràng.
3. **Thẻ Học Sinh (`.auth .card`):** Cổng đăng nhập mang dải tiêu đề thẻ học sinh gọn gàng cùng huy hiệu tròn `avt.png`.
4. **Không dùng hiệu ứng AI-slop:** Không dùng gradient tím/cyan neon, không dùng viền nảy quá đà (`bounce-easing`), không dùng dải `border-left` dày trên thẻ; dùng đổ bóng giấy tự nhiên ấm (`rgba(36, 30, 20, ...)`).
5. **Cá nhân hóa màu sắc theo từng người dùng (`MTUserPalette`):** Cho phép từng tài khoản (`uid`) chọn 6 bảng màu Học Đường hoặc tự pha màu HSV/#HEX (Lucian `#479`), tự động cân chỉnh sắc độ Sáng/Tối đạt tương phản chữ WCAG AA (`>= 4.6:1`) và đồng bộ xuyên suốt Web (`--ux-accent`, `--sc-hero-bg`) lẫn HUD Thế giới 3D (`--mc-accent*`) qua `users/{uid}/progress/main`.
