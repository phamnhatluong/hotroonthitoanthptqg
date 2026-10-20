// Cấu hình công khai (KHÔNG đặt khóa API ở đây – tệp này ai cũng đọc được).
// Triển khai trên Cloudflare Pages: để nguyên, trang tự dùng cổng AI cùng địa chỉ (/ai).
// Triển khai trên GitHub Pages + Cloudflare Worker riêng: điền địa chỉ Worker, ví dụ "https://ai.ten-ban.workers.dev/ai".
window.MT_CONFIG = { aiProxyUrl: '' };
