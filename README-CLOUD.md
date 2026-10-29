# README-CLOUD — nơi cần sửa / thay key (Firebase + Cloudinary)

Tệp này cho bạn biết **chính xác chỗ nào phải thay** để bật tính năng *lưu theo từng tài khoản* của công cụ **Phát hiện gian lận thi cử**.
Khi chưa thay key (đang là `YOUR_…`), mọi thứ vẫn chạy bình thường — chỉ riêng phần lưu theo tài khoản tự tắt và hiện dòng *"Chưa cấu hình Firebase"*.

---

## 0. Tóm tắt: cái gì lưu ở đâu

| Dữ liệu | Nơi lưu | Ai đọc được |
|---|---|---|
| Đăng nhập / tài khoản | **Firebase Authentication** (email + mật khẩu, Google) | — |
| Báo cáo (danh sách mốc nghi vấn, JSON < 1 MB) | **Firebase Storage**: `users/<uid>/cheat-reports/<thời-gian>-<camera\|video>-<mã>.json` | chỉ chủ tài khoản (do `storage.rules`) |
| Ảnh minh chứng (JPEG nhỏ ~480 px) | **Cloudinary**: `mathtutor/<uid>/cheat/<mã-ngẫu-nhiên>` (tag `mathtutor`, `uid_<uid>`) | ai có đường link (xem mục 7) |
| Xóa ảnh Cloudinary | hàm máy chủ `api/cloud-delete.js` (cần API Secret) | chỉ chủ tài khoản (xác thực bằng Firebase) |

- Ảnh chỉ được chụp/tải lên khi người dùng **tự tích** "Lưu ảnh minh chứng vào tài khoản của tôi" (camera) hoặc **tự bấm** "Lưu báo cáo + ảnh" (video). Mặc định không có ảnh nào rời khỏi máy.
- **Học sinh làm bài thi KHÔNG bị chụp/lưu ảnh nào** (phần giám sát khi thi giữ nguyên, chỉ ghi tên sự kiện vào nhật ký thi).
- Tài khoản Firebase này **độc lập** với tài khoản cục bộ của MathTutor (tài khoản `local@mathtutor.local` trong trình duyệt). Nó chỉ dùng cho việc lưu/xem báo cáo của công cụ này.

---

## 1. BẢNG "NƠI CẦN SỬA" (làm theo thứ tự)

| # | Việc | Ở đâu | Sửa gì |
|---|---|---|---|
| 1 | Thay key Firebase | **`cloud-config.js`** → khối `[1] FIREBASE` | 6 giá trị `apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId` — chép từ Firebase Console (mục 2.3) |
| 2 | Thay thông tin Cloudinary | **`cloud-config.js`** → khối `[2] CLOUDINARY` | `cloudName`, `uploadPreset` (tên preset *Unsigned*), `folder` (giữ `mathtutor` hoặc đổi — **phải trùng** `CLOUDINARY_FOLDER` ở bước 5) |
| 3 | Dán luật bảo mật Storage | Firebase Console → Storage → **Rules** | dán toàn bộ nội dung file **`storage.rules`** |
| 4 | Bật tải xuống trình duyệt (CORS) | máy bạn, 1 lần | sửa **`firebase-storage-cors.json`** (điền tên miền) rồi chạy lệnh ở mục 2.6 |
| 5 | Biến môi trường cho hàm xóa ảnh | Vercel → Project → Settings → **Environment Variables** | `FIREBASE_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, (tùy chọn) `CLOUDINARY_FOLDER`, `ALLOWED_ORIGINS` — bảng ở mục 4 |
| 6 | Deploy lại | Vercel | sau khi sửa file hoặc biến môi trường |

> **Không đặt `CLOUDINARY_API_SECRET` vào `cloud-config.js`** (file đó công khai). Secret chỉ đặt ở biến môi trường Vercel (bước 5).
> `apiKey` của Firebase web là giá trị công khai theo thiết kế; thứ bảo vệ dữ liệu là `storage.rules` + danh sách *Authorized domains*.

---

## 2. Firebase (Authentication + Storage)

1. Vào <https://console.firebase.google.com> → **Add project** (tắt Google Analytics cũng được).
2. **Build → Authentication → Get started → Sign-in method**: bật **Email/Password** và (nếu muốn nút Google) **Google**.
   - **Settings → Authorized domains**: thêm tên miền Vercel của bạn (vd. `ten-ban.vercel.app`), tên miền riêng nếu có. `localhost` thường có sẵn.
   - Không muốn nút Google: đặt `enableGoogleLogin: false` trong `cloud-config.js`.
3. **Project settings (⚙) → General → Your apps → `</>` Web app** → đăng ký app → chép khối `firebaseConfig` vào **`cloud-config.js`** (mục 1 bảng trên). Ví dụ:
   ```js
   firebase: { apiKey: 'AIza…', authDomain: 'ten-du-an.firebaseapp.com', projectId: 'ten-du-an',
               storageBucket: 'ten-du-an.firebasestorage.app', // hoặc .appspot.com — chép ĐÚNG như Console hiển thị
               messagingSenderId: '1234567890', appId: '1:1234567890:web:abc123' }
   ```
4. **Build → Storage → Get started** → chọn vị trí → **Rules** → dán nội dung **`storage.rules`** → **Publish**.
   (Hoặc dùng Firebase CLI: `firebase deploy --only storage` — đã có sẵn `firebase.json`.)
5. Gói miễn phí (Spark) đủ để thử. Lưu ý: từ 2024–2025 Google có thể yêu cầu nâng lên gói Blaze (vẫn có hạn mức miễn phí) để dùng Cloud Storage cho dự án mới — xem thông báo trong Console.
6. **CORS** (bắt buộc để trình duyệt tải lại báo cáo đã lưu). Sửa `firebase-storage-cors.json` (điền tên miền thật) rồi chạy 1 lần trong Google Cloud Shell hoặc máy có `gsutil`:
   ```
   gsutil cors set firebase-storage-cors.json gs://TEN-BUCKET
   ```
   `TEN-BUCKET` = giá trị `storageBucket` (không kèm `gs://`). Thiếu bước này, danh sách báo cáo hiện được nhưng bấm **Xem** sẽ báo lỗi mạng/CORS.

**Phiên bản SDK:** mã nạp Firebase JS SDK từ `https://www.gstatic.com/firebasejs/<firebaseVersion>/…` (mặc định `10.14.1`, đổi trong `cloud-config.js`). Phiên bản này chưa được kiểm chứng trực tiếp trong lúc làm (không có mạng) — nếu Console/trình duyệt báo không tải được, thử đổi sang bản mới hơn có trên <https://firebase.google.com/support/release-notes/js>.

---

## 3. Cloudinary (ảnh minh chứng — nhẹ hơn lưu trong trình duyệt/Firebase)

1. Tạo tài khoản <https://cloudinary.com> → Dashboard → ghi lại **Cloud name**, **API Key**, **API Secret**.
2. **Settings → Upload → Upload presets → Add upload preset**:
   - **Signing mode: Unsigned** (bắt buộc — trình duyệt tải lên trực tiếp).
   - **Folder**: để trống (mã gửi sẵn `public_id` kèm thư mục `mathtutor/<uid>/cheat/…`).
   - **Allowed formats**: `jpg,png,webp`.
   - **Incoming transformation** (khuyên dùng, chống lạm dụng dung lượng): `c_limit,w_800,q_auto:good`.
   - Lưu lại → chép **tên preset** vào `uploadPreset` trong `cloud-config.js`.
3. Điền `cloudName` (và `folder`) trong `cloud-config.js`.
4. Ảnh hiển thị trong "Đã lưu của tôi" dùng bản thu nhỏ `w_240,c_limit,q_auto,f_auto` của Cloudinary → tải nhanh, không giật.

---

## 4. Biến môi trường Vercel (chỉ cần nếu muốn nút **Xóa** xóa được cả ảnh trên Cloudinary)

| Biến | Giá trị | Ghi chú |
|---|---|---|
| `FIREBASE_API_KEY` | trùng `apiKey` ở `cloud-config.js` | để máy chủ xác thực người dùng qua Firebase |
| `CLOUDINARY_CLOUD_NAME` | cloud name | |
| `CLOUDINARY_API_KEY` | API Key | |
| `CLOUDINARY_API_SECRET` | API Secret | **bí mật**, không đưa vào mã nguồn |
| `CLOUDINARY_FOLDER` | `mathtutor` | tùy chọn; phải trùng `cloudinary.folder` ở `cloud-config.js` |
| `ALLOWED_ORIGINS` | `https://a.com,https://b.com` | tùy chọn; chỉ cần khi web gọi từ tên miền khác với tên miền Vercel |

Không đặt các biến này → nút **Xóa** vẫn xóa được *báo cáo*, nhưng ảnh trên Cloudinary còn lại (giao diện hỏi lại trước khi làm vậy; ảnh còn lại xóa thủ công theo tag `uid_<uid>` trong Cloudinary Media Library).
Hàm xóa **chỉ** cho xóa ảnh nằm trong `mathtutor/<uid>/cheat/…` của chính người đang đăng nhập (kiểm tra bằng idToken Firebase), tối đa 100 ảnh/lần.

---

## 5. Bản đồ mã nguồn (muốn sửa tính năng thì vào đâu)

| File | Vai trò |
|---|---|
| `cloud-config.js` | **cấu hình + key** (nơi bạn thay) |
| `js/cloud-account.js` | lõi: đăng nhập Firebase, lưu/đọc/xóa báo cáo (Storage), tải ảnh Cloudinary, hàng đợi tải ảnh, làm sạch dữ liệu đọc về |
| `js/v-cloud.js` | giao diện: khung đăng nhập/đăng ký/Google/quên mật khẩu, tab **Đã lưu của tôi** |
| `js/v-cheat.js` | công cụ **Phát hiện gian lận thi cử**: ô "Lưu ảnh minh chứng", nút "Lưu báo cáo", chụp ảnh khi có dấu hiệu |
| `js/v-misc.js` | thêm thẻ "Tài khoản đám mây" vào trang Tài khoản (1 dòng) |
| `api/cloud-delete.js`, `lib/cloud-delete.mjs` | hàm máy chủ xóa ảnh Cloudinary an toàn |
| `vercel.json` | rewrite `/cloud-delete` → `/api/cloud-delete`; không cache `cloud-config.js` |
| `storage.rules`, `firebase.json`, `firebase-storage-cors.json` | luật Storage, cấu hình CLI, CORS |
| `tests/cloud-*.js` | kiểm thử (mục 8) |

> Đừng đổi `deleteEndpoint` thành đường dẫn bắt đầu bằng `/api/`: trang tự chặn mọi `fetch('/api/…')` để chạy backend trong trình duyệt nên yêu cầu sẽ không bao giờ ra máy chủ. Dùng `/cloud-delete` (đã có rewrite).

---

## 6. Dùng thế nào (để bạn thử)

1. Mở **Công cụ → Phát hiện gian lận** → khung *Tài khoản đám mây* → **Tạo tài khoản** hoặc **Đăng nhập bằng Google**.
2. **Camera trực tiếp**: tích đồng ý → tích *Lưu ảnh minh chứng vào tài khoản của tôi* → Bật camera. Mỗi dấu hiệu chụp 1 ảnh nhỏ, tải lên nền (không làm giật). Bấm **Lưu báo cáo vào tài khoản** khi xong.
3. **Video quay sẵn**: chọn tệp → Phân tích → **Lưu báo cáo + N ảnh vào tài khoản**.
4. Tab **Đã lưu của tôi**: xem lại, mở ảnh gốc, **Xóa** (xóa cả ảnh Cloudinary nếu đã làm mục 4).

---

## 7. Quyền riêng tư — những điều cần biết trước khi dùng với học sinh thật

- **Ảnh Cloudinary là link công khai khó đoán** (không cần đăng nhập để mở nếu có link). Không ai liệt kê được ảnh của bạn nếu không có link, nhưng ai nhận được link thì xem được. Nếu cần chặt hơn, cần dùng ảnh loại *authenticated* với link ký (phải làm thêm ở máy chủ — chưa có trong bản này).
- Ảnh chụp người là dữ liệu cá nhân (học sinh có thể là trẻ vị thành niên): chỉ dùng khi người trước camera/phụ huynh đã được thông báo và đồng ý; ô đồng ý trong công cụ chỉ là nhắc nhở, **không thay cho văn bản đồng ý của nhà trường**.
- Kết quả chỉ là **dấu hiệu nghi vấn** từ vị trí đầu/vai, có thể nhầm; đừng xử lý kỷ luật chỉ dựa vào đó.
- Cloudinary/Firebase là bên thứ ba: kiểm tra chính sách lưu trữ dữ liệu và thời hạn giữ ảnh của nhà trường; hiện **chưa có tự động xóa sau N ngày** (có thể đặt rule vòng đời trên Cloudinary/Firebase).
- Hàm xóa ảnh chưa có giới hạn tần suất riêng (chỉ có giới hạn 100 ảnh/lần và xác thực Firebase) — nếu mở công khai rộng, cân nhắc thêm giới hạn ở Vercel/WAF.

---

## 8. Kiểm tra sau khi thay key (checklist)

Chạy lần lượt trên bản đã deploy (HTTPS):
1. Mở Công cụ → Phát hiện gian lận: khung *Tài khoản đám mây* **không còn** dòng "Chưa cấu hình Firebase".
2. Tạo tài khoản → hiện "Đã đăng nhập: …". (Lỗi `auth/unauthorized-domain` = chưa thêm tên miền vào *Authorized domains*.)
3. Camera: tích lưu ảnh → cúi đầu ~2 giây → thấy "☁ đã lưu" → ảnh xuất hiện trong Cloudinary Media Library, thư mục `mathtutor/<uid>/cheat/`.
4. **Lưu báo cáo vào tài khoản** → Firebase Console → Storage thấy `users/<uid>/cheat-reports/…json`.
5. Tab **Đã lưu của tôi** → **Xem** hiện ảnh (lỗi CORS = chưa làm mục 2.6).
6. Đăng xuất, tạo tài khoản thứ hai → danh sách trống (cách ly giữa tài khoản).
7. **Xóa** một báo cáo có ảnh → ảnh biến mất khỏi Cloudinary (cần mục 4).

Kiểm thử tự động có sẵn (không cần key, dùng Firebase/Cloudinary **giả**): `node tests/cloud-core.js`, `node tests/cloud-delete-api.js`, `node tests/cloud-config-check.js`, và `node tests/cloud-ui.js` (cần Chromium + `python3 -m http.server 8123`).
**Chưa được thử với Firebase/Cloudinary thật** — nên chạy checklist trên một lần trước khi dùng thật.
