// Cấu hình công khai (KHÔNG đặt khóa API ở đây – tệp này ai cũng đọc được).
// Triển khai trên Vercel: để nguyên, trang tự dùng cổng AI cùng địa chỉ (/ai → api/ai.js).
// Chỉ điền nếu cổng AI nằm ở địa chỉ khác, ví dụ "https://ten-ban.vercel.app/ai" (cần đặt ALLOWED_ORIGINS ở phía cổng).
window.MT_CONFIG = { aiProxyUrl: '' };
