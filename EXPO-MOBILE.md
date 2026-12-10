# MathTutor Mobile (React Native + Expo)

Ứng dụng **React Native + Expo** trong thư mục [`mobile/`](mobile/) giúp chạy và đóng gói **MathTutor** thành app gốc cho **Android (`.apk` / `.aab`)** và **iOS (`.ipa`)**, giữ nguyên toàn bộ giao diện web, Gia sư AI, chấm ảnh tự luận, nhạc nền & lưu offline, bảng công thức KaTeX và nút Back vật lý của Android.

---

## 1. Cấu hình URL web cố định (`mobile/.env`)

App đọc cố định địa chỉ web từ biến `EXPO_PUBLIC_APP_URL` trong [`mobile/.env`](mobile/.env) (mẫu tại [`mobile/.env.example`](mobile/.env.example)):

```env
EXPO_PUBLIC_APP_URL=https://ten-web-cua-ban.vercel.app
```

> Lưu ý: Không dùng địa chỉ mẫu `your-mathtutor-site.vercel.app`. Nếu chạy thử trong mạng LAN cùng máy chủ local (`npm run dev`), có thể điền `http://<IP-LAN-của-máy>:3000`.

---

## 2. Chạy thử ngay trên điện thoại (Expo Go)

1. Cài ứng dụng **Expo Go** trên điện thoại Android (CH Play) hoặc iPhone (App Store).
2. Trên máy tính, mở PowerShell tại thư mục gốc dự án và chạy:

```powershell
$env:EXPO_HOME = "D:\mathtutor-mobile-deps\.expo"
$env:TEMP = "D:\mathtutor-mobile-deps\tmp"
$env:TMP = "D:\mathtutor-mobile-deps\tmp"
npm run mobile:start -- -c
```

3. Quét mã QR hiện trên màn hình bằng **Expo Go** (Android) hoặc **Camera** (iPhone).

---

## 3. Đóng gói file `.apk` (Android) và `.ipa` (iOS) với EAS Build

1. Đăng nhập tài khoản Expo (miễn phí tại [expo.dev](https://expo.dev)):

```powershell
cd mobile
npx eas login
```

2. Build file **`.apk`** cài trực tiếp cho Android:

```powershell
npm --prefix mobile run build:android:apk
```

3. Build file **`.aab`** để đưa lên Google Play:

```powershell
npm --prefix mobile run build:android:aab
```

4. Build file **`.ipa`** cho iOS (cần tài khoản Apple Developer khi build cho máy thật, hoặc dùng profile `ios-simulator` cho máy ảo macOS):

```powershell
npm --prefix mobile run build:ios
```

---

## 4. Lưu ý về ổ đĩa `C:` và `D:`

Do ổ `C:` hiện ít dung lượng trống, thư mục `mobile/node_modules` đã được liên kết (NTFS Junction) sang:

```text
D:\mathtutor-mobile-deps\node_modules
```

Khi cài thêm gói trong `mobile/`, chỉ cần chạy script có sẵn từ thư mục gốc để tự động cài sang ổ `D:` và liên kết lại `mobile/node_modules`:

```powershell
npm run mobile:install
```

Hoặc đặt biến môi trường `npm_config_cache`, `TEMP`, `TMP`, `EXPO_HOME` sang ổ `D:` khi chạy `expo` để tránh đầy ổ `C:`.
