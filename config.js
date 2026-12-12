// Cấu hình công khai (KHÔNG đặt khóa API ở đây – tệp này ai cũng đọc được).
// Triển khai trên Vercel: để nguyên, trang tự dùng cổng AI cùng địa chỉ (/ai → api/ai.js).
// Chỉ điền nếu cổng AI nằm ở địa chỉ khác, ví dụ "https://ten-ban.vercel.app/ai" (cần đặt ALLOWED_ORIGINS ở phía cổng).
//
// alertUrl (tùy chọn, hiếm khi cần): địa chỉ https của dịch vụ Python riêng (services/alert) để xử lý AVI/MKV hoặc tệp rất lớn.
//   Phân tích video và camera khi thi đã chạy thẳng trong trình duyệt, KHÔNG cần dịch vụ này. Để trống là bình thường.
// poseLibBase / poseVersion / poseModel (tùy chọn): nơi lấy thư viện MediaPipe cho camera tư thế.
//   Mặc định: thử vendor/mediapipe/ trước, rồi CDN jsDelivr (@mediapipe/tasks-vision phiên bản ghim). Xem DEPLOY.md.
// apiBaseUrl (tùy chọn, dùng cho app PakePlus Android/iOS đóng gói tĩnh dist/): URL gốc của Vercel, ví dụ "https://ten-ban.vercel.app".
//   Khi đặt apiBaseUrl, cả Gia sư AI (/ai) và Nhạc (/music) đều tự trỏ về máy chủ Vercel đó.
// musicProxyUrl (tùy chọn): địa chỉ cổng nhạc /music nếu chạy tách domain với Vercel.
// androidApkUrl / androidApkVersion / androidApkSize (tùy chọn): link tải file .apk Android trực tiếp (hoặc để trống nếu đặt file tại downloads/mathtutor-android.apk).
// iosIpaUrl / iosAppDomain / iosDnsPreset (tùy chọn): link .ipa OTA, tên miền riêng & DNS mặc định ('cloudflare' | 'google' | 'adguard') cho iOS.
window.MT_CONFIG = {
  apiBaseUrl: '',
  aiProxyUrl: '',
  alertUrl: '',
  musicProxyUrl: '',
  androidApkUrl: '',
  androidApkVersion: '5.5.0',
  androidApkSize: '',
  iosIpaUrl: '',
  iosAppDomain: 'mathtutor-thptnd.vercel.app',
  iosDnsPreset: 'cloudflare',
};
