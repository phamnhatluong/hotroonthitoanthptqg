/* Trang "Điều khoản dịch vụ" (#/terms) — mở được cả khi chưa đăng nhập. Nội dung phản ánh đúng cách web đang hoạt động. */
(function () {
  'use strict';
  var h = App.h;
  var SECTIONS = [
    ['1. Mục đích của website', ['MathTutor là website luyện thi Toán THPT miễn phí, phục vụ mục đích học tập. Website không thay thế giáo viên và không bảo đảm kết quả thi.', 'Đề, đáp án, lời giải và hình vẽ do bộ sinh tự động, do người soạn nhập hoặc do AI tạo có thể còn sai sót; đáp án các câu trong đề cương được người soạn đối chiếu thủ công. Khi nghi ngờ, hãy hỏi giáo viên và bấm báo lỗi câu hỏi.']],
    ['2. Tài khoản', ['Bạn cung cấp thông tin đúng sự thật (họ tên, lớp, trường), giữ bí mật mật khẩu và chịu trách nhiệm về mọi hoạt động trong tài khoản của mình. Mỗi người dùng một tài khoản, không chia sẻ hoặc cho người khác thi hộ.', 'Học sinh dưới 18 tuổi nên được phụ huynh hoặc giáo viên đồng ý trước khi tạo tài khoản.']],
    ['3. Dữ liệu được thu thập và lưu', ['Thông tin tài khoản: họ tên, email, lớp, trường (lưu trên dịch vụ Google Firebase để giáo viên quản trị xem được).', 'Kết quả thi: tên đề, điểm, số câu đạt điểm tối đa, thời gian làm bài, chế độ làm bài và số lần vi phạm quy chế khi thi nghiêm túc — gửi lên Firebase để giáo viên theo dõi.', 'Dữ liệu học tập (lịch sử làm bài, tiến độ, bài làm) chủ yếu lưu trong trình duyệt của bạn. Xóa dữ liệu trình duyệt có thể làm mất chúng.', 'Chúng tôi không bán dữ liệu của bạn. Chỉ tài khoản quản trị (giáo viên) mới xem được thông tin và điểm của người dùng khác.']],
    ['4. Giám sát khi thi nghiêm túc', ['Ở chế độ thi nghiêm túc, hệ thống ghi lại các sự kiện như thoát toàn màn hình, rời tab hoặc cửa sổ, tải lại trang, cố sao chép. Nếu bạn bật camera tư thế, việc nhận diện chạy ngay trên máy bạn: hình ảnh không được ghi hình và không gửi đi; chỉ ghi tên sự kiện (liếc sang bên, cúi thấp, quay ra sau), thời điểm và thời lượng.', 'Các sự kiện này chỉ là dấu hiệu để giáo viên xem lại, không phải kết luận gian lận.']],
    ['5. AI và chấm tự luận', ['Một số chức năng (gia sư AI, chấm câu tự luận, tạo bài toán thực tế) dùng AI. Khi bạn sử dụng, nội dung câu hỏi hoặc bài làm của bạn có thể được gửi tới nhà cung cấp dịch vụ AI để xử lý. Đừng nhập thông tin cá nhân nhạy cảm vào bài làm.', 'Điểm và nhận xét do AI đưa ra chỉ mang tính tham khảo, có thể sai; bạn có thể tự chấm lại.']],
    ['6. Hành vi không được phép', ['Gian lận trong thi, làm giả điểm hoặc dữ liệu, can thiệp vào mã nguồn/hệ thống, truy cập trái phép dữ liệu của người khác, hoặc dùng website vào mục đích vi phạm pháp luật. Tài khoản vi phạm có thể bị khóa và kết quả bị hủy.']],
    ['7. Bản quyền', ['Nội dung đề cương, ma trận và đề thi thuộc nhà trường/tác giả tương ứng và chỉ dùng cho học tập nội bộ. Bạn không được sao chép, phát tán lại cho mục đích thương mại.']],
    ['8. Diễn đàn và tin nhắn', ['Khi đăng bài, bình luận hoặc nhắn tin ở Phòng chung, tên, lớp và nội dung của bạn hiển thị cho mọi người dùng đã đăng nhập. Trang cá nhân (họ tên, lớp, trường, giới thiệu, ảnh đại diện và ảnh bìa) và danh bạ để tìm người nhắn tin hiển thị cho mọi người dùng đã đăng nhập. Ảnh bạn đăng được thu nhỏ và lưu trên Firebase Storage của website.', 'Tin nhắn riêng chỉ hai người trong cuộc xem được; quản trị viên không đọc được nội dung này. Nếu bị quấy rối trong tin nhắn riêng, hãy chụp màn hình và báo thầy cô.', 'Không đăng nội dung xúc phạm, quấy rối, spam, quảng cáo, thông tin cá nhân của người khác, hay đề/đáp án gian lận. Quản trị viên có quyền xóa nội dung vi phạm và cấm đăng bài/nhắn tin. Bạn có thể báo cáo bài, bình luận và tin nhắn ở Phòng chung bằng nút "Báo cáo".']],
    ['9. Thay đổi và liên hệ', ['Website và các điều khoản này có thể được cập nhật; khi thay đổi lớn, bạn sẽ được yêu cầu chấp nhận lại. Việc tiếp tục sử dụng đồng nghĩa với việc bạn chấp nhận bản điều khoản hiện hành.', 'Mọi thắc mắc, yêu cầu xem hoặc xóa dữ liệu cá nhân, vui lòng liên hệ giáo viên quản trị lớp/trường của bạn.']],
  ];
  App.route('/terms', function () {
    var root = h('div', { class: 'terms-page' });
    root.appendChild(h('div', { class: 'row', style: { gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' } }, h('button', { class: 'btn sm', type: 'button', onclick: function () { if (history.length > 1) history.back(); else App.go('#/'); } }, App.icon('left'), 'Quay lại')));
    root.appendChild(h('h1', { style: { margin: '4px 0 6px' } }, 'Điều khoản dịch vụ'));
    root.appendChild(h('p', { class: 'muted', style: { marginTop: 0 } }, 'Phiên bản v1 · cập nhật tháng 11/2026. Vui lòng đọc kỹ trước khi sử dụng.'));
    SECTIONS.forEach(function (sec) {
      var card = h('div', { class: 'card col', style: { gap: '6px', marginBottom: '10px' } }, h('h2', { style: { margin: 0, fontSize: '1.05rem' } }, sec[0]));
      sec[1].forEach(function (t) { card.appendChild(h('p', { style: { margin: 0 } }, t)); });
      root.appendChild(card);
    });
    root.appendChild(h('p', { class: 'muted small' }, 'Bằng việc tích vào ô "Tôi chấp nhận Điều khoản dịch vụ" khi đăng nhập hoặc đăng ký, bạn xác nhận đã đọc và đồng ý với các điều khoản trên.'));
    return root;
  });
})();
