// Cấu hình công khai (KHÔNG đặt khóa API ở đây – tệp này ai cũng đọc được).
// Triển khai trên Vercel: để nguyên, trang tự dùng cổng AI cùng địa chỉ (/ai → api/ai.js).
// Chỉ điền nếu cổng AI nằm ở địa chỉ khác, ví dụ "https://ten-ban.vercel.app/ai" (cần đặt ALLOWED_ORIGINS ở phía cổng).
//
// alertUrl (tùy chọn, hiếm khi cần): địa chỉ https của dịch vụ Python riêng (services/alert) để xử lý AVI/MKV hoặc tệp rất lớn.
//   Phân tích video và camera khi thi đã chạy thẳng trong trình duyệt, KHÔNG cần dịch vụ này. Để trống là bình thường.
// poseLibBase / poseVersion / poseModel (tùy chọn): nơi lấy thư viện MediaPipe cho camera tư thế.
//   Mặc định: thử vendor/mediapipe/ trước, rồi CDN jsDelivr (@mediapipe/tasks-vision phiên bản ghim). Xem DEPLOY.md.
// musicProxyUrl (tùy chọn): địa chỉ cổng nhạc /api/music nếu chạy tách domain với Vercel.
window.MT_CONFIG = { aiProxyUrl: '', alertUrl: '', musicProxyUrl: '' };
