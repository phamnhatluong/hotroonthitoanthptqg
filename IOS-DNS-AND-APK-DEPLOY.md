# Hướng dẫn tải APK cho Android & Tạo DNS / Hồ sơ cài App Web cho iOS

Web **MathTutor** đã tích hợp sẵn **Trung tâm tải App** (nút **Tải App** ở thanh bên, trong mục **Thêm** trên điện thoại, dưới chân trang và tại `#/download`) kèm API `/app-download` và các đường dẫn chuẩn dưới đây.

---

## 1. Xuất bản file `.apk` để người dùng tải trực tiếp về Android

### Bước 1: Build file `.apk` từ dự án Expo (`mobile/`)
```powershell
cd mobile
npx eas login
npm run build:android:apk
```
Sau khi EAS Build xong, tải file `.apk` về máy.

### Bước 2: Đưa link `.apk` lên web bằng 1 trong 3 cách
- **Cách A (Khuyên dùng — Không làm nặng repo):** Upload file `.apk` lên GitHub Releases / Google Drive / R2 / Cloudflare rồi dán URL tải trực tiếp vào `config.js`:
  ```js
  window.MT_CONFIG = {
    ...,
    androidApkUrl: 'https://github.com/.../MathTutor-v5.5.0.apk',
    androidApkVersion: '5.5.0',
    androidApkSize: '42 MB',
  };
  ```
- **Cách B (Biến môi trường Vercel):** Thêm biến `ANDROID_APK_URL=https://...` trong **Vercel → Settings → Environment Variables**.
- **Cách C (Lưu trực tiếp trên server):** Đặt file tại `downloads/mathtutor-android.apk`; cổng `/downloads/mathtutor-android.apk` sẽ trả đúng `Content-Type: application/vnd.android.package-archive` và tải xuống ngay.

> Khi chưa có `.apk`, người dùng Android Chrome vẫn có thể bấm **Cài nhanh Web App (PWA)** ngay trong hộp thoại **Tải App**.

---

## 2. Tạo Hồ sơ App Web + DNS mã hóa cho iOS (`.mobileconfig`)

Không cần đưa lên App Store, iPhone / iPad chỉ cần tải tệp `.mobileconfig` tại một trong hai đường dẫn động do máy chủ tự tạo:
- Chỉ App Web toàn màn hình: `/downloads/MathTutor-iOS.mobileconfig`
- App Web toàn màn hình **kèm DNS mã hóa (DoH Cloudflare 1.1.1.1 / Google 8.8.8.8 / AdGuard)**: `/downloads/MathTutor-iOS-DNS.mobileconfig`

Hoặc tạo sẵn tệp tĩnh vào `downloads/` cho tên miền của bạn:
```powershell
npm run mobile:ios-profile -- https://ten-mien-cua-ban.vercel.app cloudflare
```

### Cách người dùng iOS cài đặt:
1. Mở web bằng **Safari** → bấm **Tải App** → chọn tab **iOS (App Web & DNS)** → chọn máy chủ DNS → bấm tải → chọn **Cho phép**.
2. Vào **Cài đặt (Settings)** trên iPhone → chọn **Đã tải về hồ sơ (Profile Downloaded)** → bấm **Cài đặt (Install)**.
3. Biểu tượng **MathTutor** (chạy toàn màn hình) sẽ xuất hiện ngoài Màn hình chính cùng cấu hình DNS mã hóa bảo mật.

---

## 3. Tạo DNS tên miền riêng để iOS tải App Web / OTA mượt mà

iOS Safari bắt buộc kết nối **HTTPS có tên miền hợp lệ** để chạy PWA / Web Clip toàn màn hình và cài đặt OTA `.ipa`.

Trong tab **DNS tên miền** của hộp thoại **Tải App**, chỉ cần nhập tên miền (ví dụ `onthitoan.vn` hoặc `app.onthitoan.vn`), hệ thống sẽ sinh sẵn:

| Tên miền | Loại | Host | Giá trị trỏ về |
|---|---|---|---|
| Tên miền gốc (`onthitoan.vn`) | `A` | `@` | `76.76.21.21` |
| `www.onthitoan.vn` | `CNAME` | `www` | `cname.vercel-dns.com` |
| Tên miền phụ (`app.onthitoan.vn`) | `CNAME` | `app` | `cname.vercel-dns.com` |

> Nếu dùng **Cloudflare DNS**, nên bật chế độ SSL/TLS là **Full (strict)**.

---

## 4. (Tùy chọn) Phân phối file `.ipa` OTA trực tiếp cho iOS

Khi có file `.ipa` đã ký (Ad-Hoc / Enterprise / Developer):
1. Upload `.ipa` lên máy chủ HTTPS (hoặc CDN R2 / GitHub).
2. Điền link vào `config.js` (`iosIpaUrl: 'https://...'`) hoặc biến môi trường Vercel `IOS_IPA_URL`.
3. Cổng `/downloads/manifest.plist` sẽ tự sinh Apple OTA `manifest.plist` tương thích chuẩn `itms-services://`.
