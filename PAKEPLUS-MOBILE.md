# Hướng dẫn đóng gói app Android (.apk) & iOS (.ipa) bằng PakePlus

Dự án đã tích hợp sẵn giao diện di động cho mọi kích thước điện thoại (iPhone tai thỏ / Dynamic Island, iPhone màn hình nhỏ 375px, Android tai thỏ / đục lỗ, xoay ngang Landscape), PWA Offline (`manifest.webmanifest`, `sw.js`), kho nhạc Offline IndexedDB (`js/mt-music-offline.js`) và cấu hình PakePlus tại `pakeplus/`.

---

## 1. Lệnh đóng gói trước khi đưa vào PakePlus

Chạy lệnh sau tại thư mục gốc dự án:

```bash
npm run build:mobile
```

Nếu bạn đóng gói dạng **Static (`dist/`)** và đã deploy API `/ai`, `/music` lên Vercel (ví dụ `https://ten-web-cua-ban.vercel.app`), chạy kèm `--api-base` để bản `dist/` gọi thẳng về máy chủ đó:

```bash
npm run build:mobile -- --api-base https://ten-web-cua-ban.vercel.app
```

> Lưu ý: Tệp `config.js` ở thư mục gốc vẫn giữ nguyên sạch sẽ; chỉ `dist/config.js` được gắn `apiBaseUrl`.

Lệnh `npm run build:mobile` tự động:
1. Tạo bộ icon vuông sắc nét từ `avt.png`: `img/icon-180.png`, `img/icon-192.png`, `img/icon-512.png`, `pakeplus/app-icon.png`.
2. Build `vendor/three/three.bundle.js` và xuất toàn bộ gói tĩnh vào thư mục `dist/`.
3. Kiểm tra không có tệp bí mật (`.env`, `.env.local`, `lib/`) bị lọt vào `dist/`.

---

## 2. Đóng gói bằng PakePlus (`github.com/Sjj1024/PakePlus`)

Tải hoặc mở **PakePlus** từ [github.com/Sjj1024/PakePlus](https://github.com/Sjj1024/PakePlus), nhập GitHub Personal Access Token (quyền `repo` và `workflow`).

### Cách A — Khuyên dùng: Đóng gói từ URL web đã deploy (Vercel)
Phù hợp nhất cho mọi tính năng **Gia sư AI (`/ai`)**, **Tìm/Tải nhạc (`/music`)**, **Firebase Auth / Google Login** và tự cập nhật mỗi khi deploy lại web:
- **App Name**: `MathTutor`
- **URL**: `https://ten-web-cua-ban.vercel.app`
- **Bundle ID / Package Name**: `vn.mathtutor.thptqg`
- **App Icon**: chọn `pakeplus/app-icon.png` (512×512 PNG)
- **Custom JS Injection**: dán toàn bộ nội dung tệp `pakeplus/inject.js`

### Cách B — Đóng gói trực tiếp thư mục tĩnh `dist/` (Chạy cục bộ trong app)
- Chọn chế độ **Local / Static (`dist`)** trong PakePlus và trỏ vào thư mục `dist/` (vừa build bằng `npm run build:mobile -- --api-base https://...`).
- Backend học tập chạy ngay trên SQLite WASM + IndexedDB trong máy; AI & Nhạc gọi về Vercel thông qua `apiBaseUrl` (các cổng `lib/ai-core.mjs` & `lib/music-core.mjs` đã mở sẵn CORS an toàn cho `tauri://localhost`, `https://tauri.localhost`, `capacitor://localhost`).
- **Custom JS Injection**: dán `pakeplus/inject.js`.

---

## 3. Cài đặt ngoài cần lưu ý cho Android & iOS

1. **Firebase Authentication (Authorized Domains)**:
   - Mở **Firebase Console → Authentication → Settings → Authorized domains**.
   - Nếu dùng Cách B (Static `dist/`), thêm `localhost` và `tauri.localhost` (nếu cho phép) hoặc ưu tiên Cách A / đăng nhập Email + Mật khẩu + Tài khoản Khách khi chạy trong WKWebView/WebView.
2. **Quyền Camera & Micro** (cho **Phòng học nhóm WebRTC**, **Chấm bài tự luận bằng camera**, **Giám sát thi**):
   - Khi build trong PakePlus Android/iOS (`pakeplus/pakeplus.config.json` liệt kê `camera`, `microphone`, `storage`), bật quyền **Camera** và **Micro** tương ứng trong cài đặt dự án PakePlus trước khi bấm **Publish / Build**.
   - Trên iOS 15.6+, bấm tải `.ipa` ở GitHub Releases của repo fork hoặc dùng AltStore / Sideloadly / TestFlight để cài lên iPhone/iPad.
   - Trên Android 7.0+, tải `.apk` từ GitHub Releases để cài trực tiếp.
