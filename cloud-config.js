// =====================================================================================================
//  CẤU HÌNH ĐÁM MÂY — ĐÂY LÀ NƠI BẠN THAY KEY (xem README-CLOUD.md để biết từng bước)
//  Các giá trị bên dưới là PLACEHOLDER (bắt đầu bằng "YOUR_"). Khi chưa thay, các chức năng lưu theo tài khoản
//  tự TẮT và hiện thông báo "chưa cấu hình"; website và công cụ vẫn dùng bình thường.
//  Tệp này công khai (ai mở web cũng đọc được) — chỉ đặt vào đây những giá trị CÔNG KHAI:
//    • Firebase "web config" (apiKey của Firebase không phải bí mật; bảo vệ bằng Security Rules + Authorized domains)
//    • Cloudinary cloudName + tên "unsigned upload preset"
//  TUYỆT ĐỐI KHÔNG đặt API Secret của Cloudinary hay khóa service account ở đây (chỉ đặt ở biến môi trường Vercel).
// =====================================================================================================
window.MT_CLOUD = {
  // [1] FIREBASE — lấy ở Firebase Console → Project settings → Your apps → Web app → "firebaseConfig"
  firebase: {
    apiKey: 'YOUR_FIREBASE_API_KEY',
    authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
    projectId: 'YOUR_PROJECT_ID',
    storageBucket: 'YOUR_PROJECT_ID.appspot.com',   // (dự án mới có thể là YOUR_PROJECT_ID.firebasestorage.app — chép đúng như Console)
    messagingSenderId: 'YOUR_SENDER_ID',
    appId: 'YOUR_APP_ID'
  },
  firebaseVersion: '10.14.1',        // phiên bản SDK nạp từ gstatic.com (đổi được; xem README-CLOUD.md mục "Phiên bản SDK")
  enableGoogleLogin: true,           // false = ẩn nút "Đăng nhập bằng Google" (nhớ bật provider Google trong Firebase Console)

  // [2] CLOUDINARY — ảnh minh chứng của công cụ "Phát hiện gian lận" được tải lên đây (nhẹ hơn lưu trong Firebase/ trình duyệt)
  cloudinary: {
    cloudName: 'YOUR_CLOUDINARY_CLOUD_NAME',
    uploadPreset: 'YOUR_UNSIGNED_UPLOAD_PRESET',   // phải là preset kiểu "Unsigned"
    folder: 'mathtutor'                            // thư mục gốc; ảnh nằm ở  <folder>/<uid>/cheat/…  (phải TRÙNG biến CLOUDINARY_FOLDER ở máy chủ)
  },

  // [3] (Tùy chọn) Đường dẫn hàm xóa ảnh Cloudinary an toàn (api/cloud-delete.js, qua rewrite trong vercel.json).
  //     Để '' nếu không dùng → không xóa được ảnh Cloudinary từ web. LƯU Ý: không dùng đường dẫn bắt đầu bằng /api/ — trang tự chặn các fetch '/api/…' để chạy backend trong trình duyệt.
  deleteEndpoint: '/cloud-delete'
};
