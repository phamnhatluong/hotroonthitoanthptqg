# Hướng dẫn xuất file `.apk` (Android) & `.ipa` (iOS) — Tự động cập nhật trên máy người dùng mỗi khi `git commit`

Tài liệu này hướng dẫn từng bước để bạn **chỉ cần đóng gói `.apk` / `.ipa` một lần**, sau đó mỗi khi bạn sửa code rồi `git commit` + `git push`, **tất cả máy điện thoại của học sinh sẽ tự động nhận giao diện & tính năng mới** mà không cần tải hay cài lại app.

---

## Phần 1. Vì sao khi bạn `commit` thì máy người dùng tự thay đổi?

Hệ thống đã được cấu hình **Cập nhật tự động 2 tầng (Zero-Reinstall Auto-Update)**:

1. **Tầng 1 — Tự động cập nhật Web & Tính năng học tập (99% các lần commit):**
   - Bản `.apk`, `.ipa` và Hồ sơ iOS (`.mobileconfig`) đều mở trực tiếp địa chỉ web chính thức của bạn (`EXPO_PUBLIC_APP_URL`, ví dụ `https://mathtutor-thptnd.vercel.app`).
   - Khi bạn chạy `git commit` và `git push origin main`:
     1. **Vercel** tự động build bản mới từ GitHub (~20–30 giây) và gắn mã commit `VERCEL_GIT_COMMIT_SHA` vào cổng `/app-download?action=version`.
     2. **Service Worker (`sw.js`)** và **`vercel.json`** chạy chế độ **Network-First (`no-cache, must-revalidate`)** cho toàn bộ `index.html`, `js/*`, `css/*` — đảm bảo không bao giờ bị kẹt cache cũ.
     3. **Bộ theo dõi phiên bản trực tiếp (`MTMobileShell.createLiveUpdateWatcher` + `AppState` trong `mobile/App.js`)**: ngay khi người dùng mở lại app trên điện thoại (hoặc sau tối đa 90 giây), máy tự phát hiện mã commit mới, xóa cache cũ và làm mới sang bản mới nhất.
     4. **Bảo vệ phòng thi**: nếu học sinh đang làm dở bài thi (`#/attempt/...`), hệ thống **không làm gián đoạn bài thi** mà chờ tới ngay sau khi nộp bài mới tự động làm mới.

2. **Tầng 2 — Tự động cập nhật vỏ React Native (`mobile/`) qua GitHub Actions (`.github/workflows/mobile-release-and-ota.yml`):**
   - Nếu bạn sửa code bên trong thư mục `mobile/` và push lên nhánh `main`, workflow GitHub Actions sẽ tự động đẩy bản cập nhật OTA qua **Expo EAS Update** (khi đã gắn `EXPO_TOKEN` trong GitHub Secrets).

> **Khi nào mới phải xuất lại file `.apk` / `.ipa`?** Chỉ khi bạn đổi **Icon app ngoài màn hình chính**, đổi **Tên app**, hoặc xin thêm **Quyền phần cứng mới của hệ điều hành** trong `mobile/app.json`. Còn mọi chỉnh sửa giao diện, đề thi, công thức KaTeX, 3D, nhạc, AI, Firebase đều **tự cập nhật 100% qua `git push`**!

---

## Phần 2. Chuẩn bị 1 lần duy nhất trước khi xuất `.apk` & `.ipa`

### Bước 1: Nối GitHub với Vercel (nếu chưa nối)
1. Đăng nhập [vercel.com](https://vercel.com) bằng tài khoản GitHub.
2. Bấm **Add New → Project** → chọn repo `phamnhatluong/hotroonthitoanthptqg` → bấm **Deploy**.
3. Sau khi xong, bạn sẽ có URL chính thức (ví dụ: `https://mathtutor-thptnd.vercel.app`).
   > Từ lúc này, mỗi lần bạn `git commit` + `git push`, Vercel tự cập nhật web trong ~25 giây.

### Bước 2: Điền URL chính thức vào `mobile/.env`
Mở tệp `mobile/.env` và thay bằng đúng URL Vercel của bạn:
```env
EXPO_PUBLIC_APP_URL=https://mathtutor-thptnd.vercel.app
```

### Bước 3: Đăng nhập tài khoản Expo EAS (miễn phí)
1. Tạo tài khoản miễn phí tại [expo.dev](https://expo.dev).
2. Mở PowerShell tại thư mục dự án và chạy:
```powershell
$env:npm_config_cache = "D:\npm-cache"
$env:TEMP = "D:\mathtutor-mobile-deps\tmp"
$env:TMP = "D:\mathtutor-mobile-deps\tmp"
$env:EXPO_HOME = "D:\mathtutor-mobile-deps\.expo"

cd mobile
npx eas-cli login --no-browser
npx eas-cli build:configure
```
> **Tránh lỗi `Error: spawn EPERM` trên Windows:** Luôn thêm `--no-browser` khi chạy `login` (nhập đúng Email/Username rồi Enter, sau đó nhập Password).
> Nếu bạn đăng ký `expo.dev` bằng **Google / GitHub** (không có mật khẩu riêng), hãy mở trình duyệt vào [expo.dev/settings/access-tokens](https://expo.dev/settings/access-tokens) → bấm **Create Token** → copy mã rồi chạy thay cho lệnh `login`:
> ```powershell
> $env:EXPO_TOKEN = "0EstI8jrk4SbYA_1JZUVeXkm2i5k_w3-rV6FKGw1"
> npx eas-cli whoami
> npx eas-cli build:configure
> ```
*(Nếu `eas` hỏi tạo Project ID trên `expo.dev`, chọn **Yes**).*

---

## Phần 3. Xuất file `.apk` cho Android (Miễn phí 100%)

Vẫn trong thư mục `mobile/` trên PowerShell, chạy lệnh (kèm `$env:EAS_SKIP_AUTO_FINGERPRINT = "1"` để bỏ qua lỗi đọc Junction trên Windows):

```powershell
$env:EAS_SKIP_AUTO_FINGERPRINT = "1"
npx eas-cli build --platform android --profile preview
```

- Khi EAS hỏi: *`Generate a new Android Keystore?`* → bấm **Y (Yes)** (Expo tự tạo và giữ chữ ký số an toàn trên cloud cho bạn).
- Chờ khoảng **5–10 phút** để máy chủ Expo biên dịch trên đám mây (không tốn ổ `C:` của máy bạn).
- Xong sẽ hiện **Link tải trực tiếp file `.apk`** + **Mã QR**.

### Đưa file `.apk` lên nút "Tải App" trên Web cho người dùng:
1. Tải file `.apk` về và upload lên **GitHub Releases** của repo (vào GitHub repo → **Releases → Create a new release** → kéo thả file `.apk` vào → bấm **Publish release** → chuột phải vào file `.apk` chọn **Copy Link Address**).
2. Mở file `config.js` ở thư mục gốc, dán link vào `androidApkUrl`:
   ```js
   androidApkUrl: 'https://github.com/phamnhatluong/hotroonthitoanthptqg/releases/download/v5.5.0/MathTutor.apk',
   ```
3. Commit & push lên GitHub → nút **Tải file APK** trên web sẽ sáng xanh và tải thẳng về mọi máy Android!

---

## Phần 4. Xuất file `.ipa` & Cài đặt cho iOS (iPhone / iPad)

Do chính sách bảo mật của Apple, iPhone/iPad chỉ cho cài file `.ipa` trực tiếp nếu tệp đó được ký bằng chứng chỉ Apple. Bạn có **2 lựa chọn**:

### Lựa chọn A — Không tốn phí $99/năm (Khuyên dùng cho học sinh iOS)
- Học sinh mở trang web trên **Safari** → bấm **Tải App** → chọn tab **iOS (App Web & DNS)** → bấm **Tải App Web + DNS iOS (`.mobileconfig`)** → vào **Cài đặt → Đã tải về hồ sơ → Cài đặt**.
- Máy iPhone sẽ có ngay biểu tượng **MathTutor** ngoài màn hình chính, chạy toàn màn hình như app gốc, không bao giờ bị thu hồi chứng chỉ và **tự động thay đổi ngay lập tức mỗi khi bạn `git commit` + `git push`**.

### Lựa chọn B — Xuất file `.ipa` Native thật sự (Khi có tài khoản Apple Developer $99/năm)
1. Để xuất `.ipa` phát hành lên **TestFlight / App Store**:
   ```powershell
   cd mobile
   npx eas-cli build --platform ios --profile production
   ```
   *(Đăng nhập Apple ID Developer khi được hỏi — EAS tự sinh Distribution Certificate & Provisioning Profile và trả về file `.ipa`)*
2. Để xuất `.ipa` cài nội bộ trực tiếp cho các máy iPhone đã đăng ký UDID (Ad-Hoc):
   ```powershell
   cd mobile
   npx eas-cli device:create
   npx eas-cli build --platform ios --profile preview
   ```
   Sau khi có file `.ipa`, upload lên HTTPS (ví dụ Cloudflare R2 / GitHub Release) và dán link vào `iosIpaUrl` trong `config.js` → nút **Cài bản Native (`.ipa`)** trên web sẽ tự kích hoạt cài đặt OTA (`itms-services://`)!

---

## Phần 5. Quy trình hằng ngày của bạn từ nay về sau

Mỗi khi bạn sửa bất kỳ giao diện, tính năng, đề thi, nhạc hay AI nào:

```powershell
git add .
git commit -m "Cap nhat tinh nang moi"
git push origin main
```

1. **Sau ~25 giây**: Vercel deploy xong bản mới.
2. **Trên điện thoại học sinh (Android `.apk`, iOS `.ipa`, iOS `.mobileconfig`, Web)**: ngay khi mở app hoặc chuyển lại màn hình app, máy tự động nhận mã commit mới và cập nhật giao diện mới nhất — **không cần xuất lại `.apk`/`.ipa`, không cần cài lại app!**

---

## Phần 6. (Tùy chọn) Bật tự động Build APK/IPA & OTA ngay trên GitHub Actions

Repo đã có sẵn workflow `.github/workflows/mobile-release-and-ota.yml`:
1. Vào [expo.dev/settings/access-tokens](https://expo.dev/settings/access-tokens) → bấm **Create Token** → copy mã.
2. Vào GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - Thêm `EXPO_TOKEN` = mã token vừa copy.
   - Thêm `EXPO_PUBLIC_APP_URL` = `https://mathtutor-thptnd.vercel.app` (URL web của bạn).
3. Từ đó bạn có thể bấm nút **Run workflow** trong tab **Actions** trên GitHub để xuất `.apk` hoặc `.ipa` bất cứ lúc nào ngay trên trình duyệt!
