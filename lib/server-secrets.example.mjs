// Mẫu tệp khóa API nội bộ phía máy chủ.
// Sao chép tệp này thành `lib/server-secrets.local.mjs` (đã nằm trong .gitignore) và điền khóa thật.
// KHÔNG đưa khóa bí mật vào `config.js` hay `cloud-config.js` vì trình duyệt tải công khai các tệp đó.
export default {
  // [1] Google Gemini AI
  GEMINI_API_KEY: '',
  GEMINI_MODEL: 'gemini-flash-latest',
  ADMIN_TOKEN: '', // Chuỗi bí mật ≥ 20 ký tự để mở Quản trị → AI
  AI_OPEN: '0',    // '1' = cho phép dùng AI không cần mã truy cập
  ACCESS_CODES: '', // Ví dụ: 'LOP12A-2026,TEST-123456'

  // [2] Upstash Redis (tùy chọn)
  KV_REST_API_URL: '',
  KV_REST_API_TOKEN: '',

  // [3] Spotify Web API (lấy từ developer.spotify.com/dashboard)
  SPOTIFY_CLIENT_ID: '',
  SPOTIFY_CLIENT_SECRET: '',

  // [4] Cloudinary Delete Secret (tùy chọn)
  CLOUDINARY_CLOUD_NAME: 'dkn9qkmxe',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
  CLOUDINARY_FOLDER: 'mathtutor',

  // [5] CORS (tùy chọn)
  ALLOWED_ORIGINS: '',
};
