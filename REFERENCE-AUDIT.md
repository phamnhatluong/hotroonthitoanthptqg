# REFERENCE-AUDIT — nguồn tham khảo đã thử mở

Ngày kiểm tra: 2026-10-17. Công cụ: WebFetch/WebSearch của môi trường lập trình (không có trình duyệt thật đăng nhập TikTok).

## 1. TikTok (11 liên kết)

| # | Liên kết | Kết quả | Dùng được? |
|---|----------|---------|-----------|
| 1 | tiktok.com/@cng.cp.ba.thpt/photo/7467027598279855380 | Bị chặn: `ROBOTS_DISALLOWED` | Không |
| 2 | tiktok.com/@thuydungtoan/video/7687207340260543752 | `ROBOTS_DISALLOWED` | Không |
| 3 | tiktok.com/@codungtoan.auroraedu/video/7682057196007361799 | `ROBOTS_DISALLOWED` | Không |
| 4 | tiktok.com/@cng.cp.ba.thpt/photo/7677595918538919176 | `ROBOTS_DISALLOWED` | Không |
| 5 | tiktok.com/@chidt264/video/7550616934426119431 | `ROBOTS_DISALLOWED` | Không |
| 6 | tiktok.com/@chidt264/video/7667129924330720533 | `ROBOTS_DISALLOWED` | Không |
| 7 | tiktok.com/@tuduymotiktok/video/7365857481177779463 | `ROBOTS_DISALLOWED` | Không |
| 8 | tiktok.com/@vip.tti/video/7378027326249995528 | `ROBOTS_DISALLOWED` | Không |
| 9 | tiktok.com/@tiemtoantuduy/video/7677515376028028178 | `ROBOTS_DISALLOWED` | Không |
| 10 | vt.tiktok.com/ZSgNhfEqw/ | `ROBOTS_DISALLOWED` | Không |
| 11 | vt.tiktok.com/ZSgNh3oGn/ | `ROBOTS_DISALLOWED` | Không |

**Kết luận:** 0/11 truy cập được. Trang yêu cầu không cho công cụ tự động đọc; mình không dùng cách vòng (cache, bản sao, scraper) để lách điều đó.
**Hệ quả:** không có phương pháp, dạng toán hay thao tác máy tính nào trong MathTutor được lấy từ các video này. Mọi lời giải/phương pháp trong dự án là do MathTutor viết độc lập và được kiểm tra số (xem `tests/formula-check.js`). Nếu bạn muốn dùng nội dung video, hãy dán phụ đề/ảnh chụp trang vào cuộc trò chuyện; khi đó sẽ viết lại lời giải độc lập và ghi nguồn.

## 2. Tài liệu Casio chính thức

| Nguồn | Kết quả |
|-------|---------|
| support.casio.com/global/vi/fx/manual/fx-580VNX_VI/ (trang gốc) | Lỗi máy chủ khi tải qua công cụ |
| …/using_calculation_modes/equation_calculations/ (Tính toán phương trình) | **Đọc được** (văn bản) |
| …/using_calculation_modes/statistical_calculations/ (Thống kê) | **Đọc được** |
| …/function_calculations/sum_calculations/ (Phép tính Σ) | Lỗi máy chủ khi tải |
| support.casio.com/global/vi/calc/manual/fx-880BTG_vi/ (fx-880BTG) | Lỗi máy chủ khi tải qua công cụ |
| Tìm kiếm chỉ mục các trang fx-580VN X (SOLVE, bất phương trình, hồi quy, Σ…) | Có trong kết quả tìm kiếm, chưa đọc nội dung |

**Giới hạn quan trọng:** văn bản trích được **không chứa biểu tượng phím** (ví dụ ghi "nhấn phím [ ]"), và dấu trừ trong các ví dụ bị mất. Vì vậy:
- Chỉ đối chiếu được ở cấp **menu/nhãn trên màn hình** (Equation/Func → Polynomial → chọn bậc → nhập hệ số → giải; Statistics → 1-Variable → nhập dữ liệu → Statistics Calc → Variable/Min-Max…).
- **Không** thể xác nhận chuỗi phím vật lý chính xác (ví dụ vị trí phím SHIFT/OPTN) từ tài liệu đã đọc. MathTutor vì thế không hiển thị chuỗi phím vật lý như hướng dẫn chính thức.

### Thông tin đã trích (diễn đạt lại, không sao chép nguyên văn)
- **Phương trình (fx-580VN X):** chọn ứng dụng Equation/Func trong MENU → chọn **Polynomial** (hệ phương trình tuyến tính 2–4 ẩn là **Simul Equation**) → chọn bậc → nhập từng hệ số trong Bộ soạn thảo hệ số → thực hiện giải; nghiệm hiện lần lượt; có thể không có nghiệm thực/nghiệm vô tỉ tùy cài đặt Input/Output và Complex. Đổi loại phương trình sẽ xóa các hệ số. Trang có ví dụ x²+2x+3=0, x³+3x²−2=0, x⁴+x³−2x²−x+1=0.
- **Thống kê:** MENU → Statistics → chọn 1-Variable → nhập dữ liệu, mỗi giá trị kết thúc bằng phím nhập; bật cột Freq trong cài đặt nếu có tần số → từ trình soạn thảo vào Statistics Calc → mục Variable cho x̄, σx, sx; mục Min/Max cho Q1, Med, Q3.

### Chưa xác minh
- Mọi hướng dẫn cho **fx-880BTG** (trang không tải được qua công cụ). Dữ liệu hiện có ở bảng `calculator_guides` có trích dẫn tới PDF tiếng Anh của Casio nhưng chưa được đọc lại trong phiên này.
- Chuỗi phím vật lý, bố cục phím, kết quả hiển thị thực tế trên máy.
- **Chưa hướng dẫn nào được thử trên máy Casio thật.**

## 3. Cách MathTutor ghi trạng thái xác minh Casio
`doc_checked_menu` = đối chiếu tài liệu chính thức ở cấp menu; `simulated` = đã chạy thử trên mô phỏng của website (không phải máy thật); `device_tested` = chỉ đặt khi có bằng chứng thử máy thật (hiện **không có**); `unverified` = chưa đối chiếu.
