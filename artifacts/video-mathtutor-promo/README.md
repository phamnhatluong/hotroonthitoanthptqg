# MathTutor THPTND — Video Package (`creative/pexels-hook-dark` & `creative/pexels-hook-dark-sfx`)

Gói tài nguyên dựng sẵn chuẩn 9:16 (`1080×1920`, `30 FPS`, `134s / 4020 frames` đồng bộ khớp file giọng đọc `voice.mp3` dài `132.94s`) cho nền tảng **MathTutor** (`https://mathtutor-thptnd.vercel.app/`), sử dụng **logo/avatar mới thật của trang web** (`avt.png`) và **10 ảnh chụp giao diện dark-mode thật** từ website.

## Cấu trúc gói

```text
artifacts/video-mathtutor-promo/
├── public/mathtutor-promo/
│   ├── avt.png                  # Avatar/logo mới tải trực tiếp từ https://mathtutor-thptnd.vercel.app/avt.png?v=2
│   └── ui/                      # 10 ảnh giao diện thật (1280×800, dark mode)
│       ├── 01-home.png          # Trang chủ (#/)
│       ├── 02-learn.png         # Học theo chương (#/learn)
│       ├── 03-practice.png      # Luyện tập theo dạng toán (#/practice)
│       ├── 04-exams.png         # Danh sách đề thi chuẩn 3 dạng thức (#/exams)
│       ├── 05-tutor.png         # Gia sư AI (#/tutor)
│       ├── 06-casio.png         # Chuyên đề Casio (#/casio)
│       ├── 07-casio-sim.png     # Mô phỏng máy tính Casio fx (#/casio-sim)
│       ├── 08-stats.png         # Thống kê học tập (#/stats)
│       ├── 09-remedial.png      # Phòng Luyện Khắc Phục 10x (#/remedial)
│       └── 10-roadmap.png       # Lộ trình 6 bậc (#/roadmap)
├── videos/
│   ├── mathtutor-promo-silent/  # Variant 1: creative/pexels-hook-dark (voiceover only)
│   └── mathtutor-promo-sfx/     # Variant 2: creative/pexels-hook-dark-sfx (bgMusic + transition SFX)
├── src/
│   ├── MathTutorScenes.tsx
│   ├── MathTutorPromoSilent.tsx
│   └── MathTutorPromoSfx.tsx
└── scripts/
    └── hydrate-pexels.mjs       # Gọi CLI Pexels chính thức và điền backgroundVideo thật vào 2 file spec.json
```

## Các bước chạy trong host project `premium-video-tool`

1. **Đồng bộ template (nếu chưa làm):**
   Copy `creative-pexels-hook-dark` vào `premium-video-tool/load-templates/` và chạy:
   ```bash
   npm run sync-templates
   ```
2. **Copy gói này vào root của `premium-video-tool`:**
   Copy 4 thư mục `public/`, `videos/`, `src/`, `scripts/` trong `artifacts/video-mathtutor-promo/` vào thư mục gốc của `premium-video-tool`.
3. **Cấu hình `PEXELS_API_KEY`** trong `.env.local` hoặc `.env`, sau đó lấy **remote portrait MP4 thật** cho Scene 01 (không tải video về local):
   ```bash
   node scripts/hydrate-pexels.mjs "student studying math desk dark"
   ```
4. **Tạo voiceover tiếng Việt tự động bằng ElevenLabs (`eleven_v4`, `languageCode: "vi"`):**
   - Kết nối ElevenLabs (chưa cần dán tay key):
     ```bash
     npx -y @elevenlabs/cli@latest onboard init
     ```
   - Hoặc nếu bạn đã có key, dán vào dòng `ELEVENLABS_API_KEY=...` trong `.env` rồi kiểm tra bằng `npx -y @elevenlabs/cli@latest onboard check`.
   - Cài SDK `@elevenlabs/elevenlabs-js` (nếu chưa có) và chạy script tạo đồng thời cả 2 file `voice.mp3`:
     ```bash
     npm install @elevenlabs/elevenlabs-js
     node scripts/generate-voice-elevenlabs.mjs
     ```
   - File xuất ra tự động tại:
     - `public/mathtutor-promo-silent/voice.mp3`
     - `public/mathtutor-promo-sfx/voice.mp3`
5. **Kiểm tra `bgMusic` cho bản SFX:**
   Đảm bảo `videos/mathtutor-promo-sfx/spec.json > video.bgMusic` khớp với `defaultBgMusic` của `creative/pexels-hook-dark-sfx` trong `src/templates/registry.ts`.
6. **Đăng ký 2 composition trong `src/Root.tsx` (`1080×1920`, `30 FPS`, `4020 frames`) và render MP4 H.264:**
   ```bash
   npx remotion render MathTutorPromoSilent out/mathtutor-promo-silent.mp4 --codec=h264
   npx remotion render MathTutorPromoSfx out/mathtutor-promo-sfx.mp4 --codec=h264
   ```
