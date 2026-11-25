# Domain Model — MathTutor Study-to-Unlock Platform

Tài liệu này mô hình hóa các thực thể miền, quan hệ bất biến, máy trạng thái, công thức tính **Exam Perfection Rate** / **Account Perfection Rate** / **Perfection Score**, và cách hóa giải các mâu thuẫn giữa codebase cũ với kiến trúc **Study-to-Unlock** mới. Mọi thuật ngữ in đậm tuân thủ nghiêm ngặt [GLOSSARY.md](../GLOSSARY.md).

---

## 1. Đối chiếu & Hóa giải Mâu thuẫn với Codebase Cũ

| Khái niệm | Codebase cũ (`e1` / `w2`) | Mô hình miền mới (Chuẩn hóa) | Lý do thay đổi |
| :--- | :--- | :--- | :--- |
| **Đơn vị đo làm chủ** | `Perfect Rate (PR)` tính trên mẫu số cứng 34 kỹ năng qua `Mastery Challenge` (`2 vòng × 5 câu`, đạt `5/5`). | **Exam Perfection Rate** theo từng **Mock Exam** + **Account Perfection Rate** trên tập **Qualifying Exams** (sàn mẫu số 5 đề). | Gắn trực tiếp trải nghiệm làm đề thi thử với động lực sửa sai từng dạng bài cụ thể vừa mắc phải trong đề. |
| **Cơ chế sửa sai** | `Mastery Challenge` tách rời khỏi đề thi vừa nộp; câu sai trong đề không khóa trực tiếp tiến độ đề đó. | Mỗi **Question Archetype** trả lời sai trong **Qualifying Exam** sinh ra một **Pending Weakness** gắn với đề đó; cần giải đúng **10 câu mới** (**Remedial Drill**) để chuyển thành **Cleared Weakness** và kéo **Exam Perfection Rate** lên `100%`. | Tạo vòng lặp phản hồi khép kín *"Thi thử → Phát hiện lỗ hổng → Khắc phục gấp 10 lần → Đạt 100% Hoàn hảo"*. |
| **Bậc đặc quyền & Cổng vào Game** | `RANKS` (`1..6`) lưu `highestRank` vĩnh viễn; ở `0%` đã vào thẳng đảo cá nhân `32×32`. | **Privilege Tier** (`Tier 0..5`, mỗi bậc `20%`) tính theo **Account Perfection Rate** *hiện hành*; `0%–19%` khóa sandbox tại **Tutorial Hub**; mở dần `16×16` (`20%`) → `32×32` + **Visit Mode** (`40%`) → **Creative Flight** + **Published Map** (`60%`) → `64×64` + **Guardian Boss** (`80%`) → **Hall of Fame Monument** (`100%`). | Đúng triết lý *Study-to-Unlock*: mỗi mốc `20%` mang lại quyền năng gameplay rõ rệt; giữ động lực duy trì phong độ mà không xóa công trình cũ khi tỷ lệ tạm giảm. |
| **Bảng xếp hạng** | Một bảng `Rank Arena` đơn lẻ (chủ yếu theo `PR` và `PP` mùa). | **Leaderboard** đa chỉ số gồm 3 bảng chuyển đổi mượt: (a) **Perfection Leaderboard**, (b) **Activity Leaderboard**, (c) **Exam High-Score Leaderboard** lọc theo từng đề. | Tôn vinh đồng thời độ chính xác tuyệt đối, sự chăm chỉ rèn luyện 10x và thành tích đỉnh cao trên từng đề thi. |
| **Cốt truyện Voxel** | Tồn tại song song tên *THE LOST EQUATION* (5 chương) và *Echoes of the Shattered Realm* (3 chương + kết). | Hợp nhất thành **Chronicles of the Knowledge Realm** (4 chương cốt truyện chính mở theo `Tier 1..4`, đỉnh điểm là **Guardian Boss** ở Chương 4 và **Hall of Fame Monument** ở `Tier 5`). | Đồng bộ tuyệt đối nhịp mở khóa cốt truyện với 6 bậc đặc quyền `20%`. |

---

## 2. Sơ đồ Quan hệ Thực thể Miền (ER Diagram)

```mermaid
erDiagram
    LEARNER ||--o{ EXAM_ATTEMPT : "submits"
    MOCK_EXAM ||--o{ EXAM_ATTEMPT : "is_taken_in"
    LESSON ||--o{ QUESTION_ARCHETYPE : "defines"
    SCHOOL_OUTLINE ||--o{ QUESTION_ARCHETYPE : "preserves"
    MOCK_EXAM }o--|{ QUESTION_ARCHETYPE : "samples"
    EXAM_ATTEMPT ||--o{ PENDING_WEAKNESS : "generates_on_wrong_answer"
    QUESTION_ARCHETYPE ||--o{ PENDING_WEAKNESS : "categorizes"
    PENDING_WEAKNESS ||--|| REMEDIAL_DRILL : "requires_10_correct_in"
    LEARNER ||--|| PRIVILEGE_TIER : "currently_holds"
    LEARNER ||--o| PERSONAL_PLOT : "builds_on"
    PERSONAL_PLOT ||--o{ PUBLISHED_MAP : "snapshots_as"
    LEARNER ||--o{ MAP_LIKE : "endorses"
    PUBLISHED_MAP ||--o{ MAP_LIKE : "receives"
    LEARNER ||--o| HALL_OF_FAME_MONUMENT : "places_at_100_pct"
```

---

## 3. Công thức Toán học Chuẩn của Miền

### 3.1. Điều kiện **Qualifying Exam** (Đề thi Hợp lệ để xét Đặc quyền & Xếp hạng)
Một **Exam Attempt** $a$ trên **Mock Exam** $e$ được công nhận là hợp lệ để tính vào **Account Perfection Rate** và **Leaderboard** khi thỏa mãn đồng thời:
1. Tổng số câu hỏi của đề $N_e \ge 10$ (hoặc thuộc mẫu đề chuẩn / **School Outline** chính thức).
2. Tỷ lệ câu đã trả lời $\ge 50\%$ tổng số câu ($\text{answered}_a \ge \lceil 0.5 N_e \rceil$).
3. Thời gian làm bài thực tế $\text{durationSec}_a \ge 180\text{s}$ (trừ chế độ mô phỏng kiểm thử tự động có cờ xác thực riêng).
4. Không bị gắn cờ vi phạm nghiêm trọng bởi quy trình hậu kiểm của **Teacher**.

### 3.2. **Exam Perfection Rate** (`0%–100%`) & Quy tắc Khắc phục 10x
Xét một **Qualifying Exam** $e$ gồm $N_e$ câu hỏi. Trong lần làm gốc tốt nhất (hoặc lần làm hiện hành đang theo dõi khắc phục) của **Learner**:
- Gọi $Q_{\text{wrong}}(e)$ là tập các câu hỏi bị trả lời sai hoặc bỏ trống ($|Q_{\text{wrong}}(e)| = W_e$, số câu đúng ban đầu $C_e = N_e - W_e$).
- Nhóm $Q_{\text{wrong}}(e)$ theo **Question Archetype** $k \in \mathcal{K}_{\text{wrong}}(e)$, trong đó mỗi dạng $k$ chiếm $w_{e,k}$ câu sai ($\sum_{k} w_{e,k} = W_e$).
- Mỗi $k \in \mathcal{K}_{\text{wrong}}(e)$ sinh ra đúng **một Pending Weakness** gắn với cặp `(learner, exam e, archetype k)` cùng một **Remedial Drill** yêu cầu trả lời đúng $10$ câu mới thuộc đúng **Question Archetype** $k$ ($p_{e,k} \in \{0, 1, \dots, 10\}$).
- Khi $p_{e,k} = 10$, **Pending Weakness** đó chuyển trạng thái thành **Cleared Weakness** ($\mathbb{I}_{\text{cleared}}(e,k) = 1$; khi $p_{e,k} < 10$ thì tiến độ đóng góp từng phần tỷ lệ $\frac{p_{e,k}}{10}$ hoặc chỉ chốt khi đủ $10/10$ — **Quyết định miền chuẩn:** câu lỗi chỉ được xóa hoàn toàn khi đạt đủ $10/10$, nhưng thanh tiến độ hiển thị trực quan $p_{e,k}/10$; tại mốc $p_{e,k} = 10$, toàn bộ $w_{e,k}$ câu sai của dạng $k$ trong đề $e$ được phục hồi!):

$$
\text{ExamPerfectionRate}(e) = \frac{C_e + \sum_{k \in \mathcal{K}_{\text{wrong}}(e)} w_{e,k} \cdot \mathbb{I}(p_{e,k} = 10)}{N_e} \times 100\%
$$

- **Tính chất cốt lõi:**
  - Ngay sau khi nộp bài: $\text{ExamPerfectionRate}(e) = \frac{C_e}{N_e} \times 100\%$.
  - Mỗi khi hoàn thành trọn vẹn một **Remedial Drill** (`10/10` câu đúng), $\text{ExamPerfectionRate}(e)$ tăng bậc thang tương ứng với trọng lượng lỗi $w_{e,k}/N_e$.
  - Khi mọi **Pending Weakness** của đề $e$ đều đạt `10/10` ($\forall k,\; p_{e,k} = 10$), $\text{ExamPerfectionRate}(e) = \mathbf{100\%}$ và đề $e$ trở thành **Perfected Exam**!

### 3.3. **Account Perfection Rate** (`0%–100%`) — Chống lách luật 1 đề
Gọi $\mathcal{E}_{\text{distinct}}$ là tập các **Qualifying Exams** phân biệt (theo mã mẫu đề / phân đoạn **School Outline** / cấu trúc đề độc lập) mà **Learner** đã tham gia, và $M_{\text{baseline}} = 5$ là số đề chuẩn tối thiểu của chiến dịch 5 mốc đặc quyền (`20% × 5 = 100%`):

$$
\text{AccountPerfectionRate} = \text{round}_1\!\left(\frac{\sum_{e \in \mathcal{E}_{\text{distinct}}} \text{ExamPerfectionRate}(e)}{\max\!\big(|\mathcal{E}_{\text{distinct}}|,\; 5\big)}\right)
$$

- **Hệ quả thiết kế hoàn hảo:**
  - Chưa làm đề nào ($|\mathcal{E}_{\text{distinct}}| = 0$): `0.0%` → `Tier 0`.
  - Làm xong Đề chuẩn #1 đạt `70%`, sau đó hoàn thành **Remedial Drill** `10x` để kéo Đề #1 lên `100%`: $\frac{100\%}{5} = \mathbf{20.0\%}$ → **Mở khóa ngay `Tier 1` (Game Unlock + Ô đất `16×16` + Chương 1)** ngay sau đề đầu tiên được khắc phục trọn vẹn!
  - Hoàn hảo lần lượt 2, 3, 4, 5 đề chuẩn phân biệt → chạm chính xác các cột mốc **`40%` (`Tier 2`)**, **`60%` (`Tier 3`)**, **`80%` (`Tier 4`)**, **`100%` (`Tier 5`)**!
  - Khi làm thêm Đề thứ 6 mà mới đạt `60%` (còn lỗi chưa sửa): $\frac{500\% + 60\%}{6} = \mathbf{93.3\%}$ (`Tier 4`) → tạo động lực thực chất phải hoàn thành **Remedial Drill** `10x` của Đề thứ 6 để giành lại ngôi `100%` (`Tier 5`)!

### 3.4. **Perfection Score** (Điểm Hoàn Hảo Xếp hạng Không Trần)
Để phân định thứ hạng công bằng giữa những **Learners** có cùng **Account Perfection Rate** (ví dụ hai học sinh cùng đạt `100%`, nhưng một người đã làm chủ 18 đề và người kia mới làm chủ 5 đề):

$$
\text{PerfectionScore} = 1000 \cdot |\mathcal{E}_{\text{perfected}}| + 150 \cdot N_{\text{drillsCleared}} + \sum_{e \in \mathcal{E}_{\text{distinct}}} \text{round}\!\big(10 \cdot \text{BestScore10}(e)\big) + 25 \cdot S_{\text{bestAccuracyStreak}}
$$

Trong đó:
- $|\mathcal{E}_{\text{perfected}}|$: tổng số **Perfected Exams** (`ExamPerfectionRate = 100%`).
- $N_{\text{drillsCleared}}$: tổng số **Remedial Drills** `10x` đã hoàn thành hợp lệ.
- $\text{BestScore10}(e) \in [0, 10]$: điểm gốc cao nhất trên thang 10 của đề $e$.
- $S_{\text{bestAccuracyStreak}}$: chuỗi trả lời đúng liên tiếp cao nhất trong các phiên **Remedial Drill** và **Qualifying Exam** (giới hạn đóng góp tối đa theo mùa hoặc trần hợp lý `S ≤ 100` để tránh cày vô hạn một dạng dễ).

---

## 4. Máy Trạng Thái Miền (State Machines)

### 4.1. Vòng đời Khắc phục Lỗ hổng (**Pending Weakness** → **Perfected Exam**)

```mermaid
stateDiagram-v2
    [*] --> AttemptInProgress : Learner bắt đầu Qualifying Exam
    AttemptInProgress --> GradedFlawless : Nộp bài (0 câu sai)
    AttemptInProgress --> GradedWithWeaknesses : Nộp bài (≥ 1 câu sai)

    GradedFlawless --> PerfectedExam : Exam Perfection Rate = 100%

    GradedWithWeaknesses --> RemedialInProgress : Tạo Pending Weakness cho mỗi Question Archetype sai (0/10)
    RemedialInProgress --> RemedialInProgress : Trả lời đúng câu mới (+1/10) hoặc sai (giữ k/10, hiện giải thích từng bước, reset chuỗi)
    RemedialInProgress --> WeaknessCleared : Đạt đủ 10/10 câu đúng hợp lệ

    WeaknessCleared --> RemedialInProgress : Vẫn còn Pending Weakness khác của cùng đề
    WeaknessCleared --> PerfectedExam : Mọi Pending Weakness của đề đều đã Cleared (Exam PR = 100%)
```

### 4.2. Ma trận 6 Bậc Đặc Quyền (**Privilege Tiers** `0%–100%`)

| Bậc | Khoảng **Account Perfection Rate** | Tên định danh | Quyền năng mở khóa trong **Knowledge Realm** & Nền tảng |
| :--- | :--- | :--- | :--- |
| **Tier 0** | `0.0% – 19.9%` | **Người Tập Sự (Locked Sandbox)** | Chỉ xem trước **Tutorial Hub** trung tâm; khóa đặt/phá khối và sinh tồn; hiển thị biểu ngữ CTA dẫn thẳng tới **Qualifying Exam** hoặc **Remedial Drill** `10x` đang chờ. |
| **Tier 1** | `20.0% – 39.9%` | **Người Khai Phá (Game Unlock)** | Mở khóa gameplay chính thức, **Personal Plot** `16×16`, khối cơ bản (`grass, dirt, wood, stone`), vòng lặp sinh tồn (Máu / Đói / Thể lực, chu kỳ Ngày–Đêm) và **Chương 1** của **Chronicles of the Knowledge Realm**. |
| **Tier 2** | `40.0% – 59.9%` | **Nhà Thám Hiểm (Explorer & Visit)** | Mở khóa **Visit Mode** (tham quan **Published Maps** & **Showcase Maps** chỉ-đọc + thả **Map Like**), mở rộng đồng tâm **Personal Plot** lên `32×32`, khối & công cụ bậc trung, và **Chương 2**. |
| **Tier 3** | `60.0% – 79.9%` | **Kiến Trúc Sư (Architect & Publishing)** | Mở khóa **Creative Flight**, khối trang trí & phát sáng (emissive), xuất bản/chia sẻ mã **Published Map** nén cho người khác tham quan, và **Chương 3**. |
| **Tier 4** | `80.0% – 99.9%` | **Bậc Thầy Kiến Tạo (Master Builder)** | Mở rộng đồng tâm **Personal Plot** lên `64×64`, khối pha lê hiếm & hiệu ứng hạt (VFX), biển chỉ dẫn (Signposts) & cổng dịch chuyển (Portals) tương tác trên bản đồ riêng, mở khóa **Chương 4 (Chương Cuối)** & **Guardian Boss**. |
| **Tier 5** | `100.0%` | **Huyền Thoại Tuyệt Đối (Absolute Legend)** | Quyền đặt **Hall of Fame Monument** độc quyền tại **Tutorial Hub** chung, mở khóa toàn bộ bản thiết kế (Blueprints), và hiệu ứng **Legend Aura** trên **Leaderboard** & hồ sơ. |

---

## 5. Kịch bản Biên & Quy tắc Xử lý (Edge-Case Scenarios)

1. **Kịch bản 1 — Tạm tụt bậc khi làm đề mới chưa hoàn hảo (Non-Destructive Plot Freeze):**
   - *Tình huống:* **Learner** đang ở `82%` (`Tier 4`, đã xây công trình ở vành đai `64×64` và đang bật **Creative Flight**), sau đó làm thêm Đề chuẩn thứ 6 chỉ đạt `30%`, kéo **Account Perfection Rate** xuống `73.3%` (`Tier 3`, giới hạn `32×32`).
   - *Quy tắc miền:* **Tuyệt đối không xóa khối đã đặt!** Vùng `32×32` trung tâm vẫn xây/phá bình thường; vành đai ngoài `32×32..64×64` chuyển sang trạng thái *Đóng băng Bảo toàn* (hiển thị đường viền hổ phách mờ và thông báo *"Hoàn thành 10x Remedial Drill của Đề #6 để mở khóa lại vùng 64×64"*). Nếu giảm xuống dưới `60%`, **Creative Flight** tự hạ cánh an toàn không gây sát thương rơi.

2. **Kịch bản 2 — Làm lại cùng một Mock Exam khi đang có Pending Weakness dở dang (`6/10`):**
   - *Tình huống:* **Learner** có lỗi dạng `Tiệm cận` đang luyện được `6/10` ở Đề #2, sau đó thi lại chính Đề #2 và trả lời **đúng** câu `Tiệm cận` đó (hoặc lại trả lời sai một dạng khác).
   - *Quy tắc miền:* Mỗi **Mock Exam** giữ kỷ lục tốt nhất cho từng nhóm dạng bài: nếu lần thi lại trả lời đúng hoàn toàn dạng `Tiệm cận` trong điều kiện thi chuẩn thì **Pending Weakness** đó được ghi nhận đã khắc phục; nếu vẫn sai dạng đó thì tiến độ `6/10` của **Remedial Drill** được giữ nguyên (không bị xóa về `0/10`).

3. **Kịch bản 3 — Trả lời sai trong lúc làm Remedial Drill `10x`:**
   - *Tình huống:* Học sinh mất gốc đang ở câu đúng thứ `7/10` thì làm sai một câu.
   - *Quy tắc miền:* Giữ nguyên mốc `7/10` câu đúng đã tích lũy, nhưng **reset chuỗi chính xác liên tiếp (`accuracyStreak = 0`)**, hiển thị ngay lời giải từng bước của câu vừa sai, và sinh một câu mới khác tham số của cùng **Question Archetype** để học sinh hiểu bản chất rồi mới đi tiếp lên `8/10`.

4. **Kịch bản 4 — Câu hỏi Tự luận Phần IV trong School Outline (không có đáp án chấm tự động 100%):**
   - *Tình huống:* Đề cương Nguyễn Du có 30 câu tự luận Phần IV chấm tham khảo qua **AI Tutor**.
   - *Quy tắc miền:* Chỉ các câu chấm xác định (`mcq`, `tf`, `short`) hoặc các dạng bài có bộ sinh kiểm chứng thuộc cùng **Lesson** mới sinh **Remedial Drill** tự động; câu tự luận giữ nhãn minh bạch *"Chấm tham khảo bằng AI — không tự động khóa đặc quyền"* đúng cam kết trung thực của sản phẩm.
