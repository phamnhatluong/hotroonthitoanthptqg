# Architecture Plan — MathTutor Study-to-Unlock Rebuild

Tài liệu này định nghĩa kiến trúc tái cấu trúc toàn diện cho nền tảng luyện thi Toán THPT **MathTutor** và thế giới mở 3D **Knowledge Realm**. Mọi thuật ngữ miền tuân theo [GLOSSARY.md](../GLOSSARY.md) và các quyết định nền tảng tại [ADR-0001](./adr/0001-dual-adapter-persistence-seam.md), [ADR-0002](./adr/0002-preserve-verified-math-core-behind-deep-module.md), [ADR-0003](./adr/0003-current-perfection-rate-gating-with-non-destructive-downgrade.md).

Mọi thuật ngữ thiết kế phần mềm trong tài liệu này sử dụng nhất quán bộ từ vựng **Deep Module**: **module**, **interface**, **implementation**, **depth** (**deep** / **shallow**), **seam**, **adapter**, **leverage**, và **locality**.

---

## 1. Chẩn đoán Ma sát Kiến trúc Hiện tại (Friction Audit & Deletion Test)

Codebase hiện tại nạp tuần tự **35 thẻ `<script>` toàn cục** trong `index.html`, giao tiếp qua biến `window.*` và ghi đè hàm mạng của trình duyệt. Kết quả kiểm tra bằng **Deletion Test** cho thấy 5 cụm rò rỉ nghiêm trọng:

| Cụm hiện trạng | Hiện tượng ma sát & Rò rỉ qua Seam | Kết quả Deletion Test & Cơ hội Làm sâu (Deepening) |
| :--- | :--- | :--- |
| **Chuỗi vá chồng nội dung Toán** (`js/static-backend.js` 7.596 dòng + `js/ext-backend.js` + `js/nd-backend.js` + `js/static-boot.js`) | `static-boot.js` chiếm quyền `window.fetch('/api/...')` toàn cục để giả lập HTTP nội bộ; `MTExt.install` và `MTND.install` đột biến trực tiếp đối tượng `backend` sau khởi tạo. Hiểu một luồng tạo **Mock Exam** phải nhảy qua 6 tệp. | Xóa `static-boot.js` và chuỗi vá chồng làm lộ rõ toàn bộ logic vốn thuộc về **một deep module duy nhất**: `MathCurriculumModule` (`local-substitutable`). |
| **Tách đôi chấm điểm & tiến độ làm chủ** (`static-backend.js` SQLite + `mt-scores.js` + `mt-eco-core.js` + `mt-econ.js`) | Điểm **Exam Attempt** lưu một nơi (SQLite + `scores`), còn `PR` 34 kỹ năng lưu nơi khác (`eco/{uid}/mastery`). Các màn hình `v-exam.js` và `v-rewards.js` phải tự khâu nối hai trạng thái, thiếu **locality** để thực thi quy tắc **Pending Weakness** → **Remedial Drill** `10x`. | Hợp nhất toàn bộ vòng đời chấm thi, sinh **Pending Weakness**, luyện `10x` **Remedial Drill**, tính **Exam Perfection Rate**, **Account Perfection Rate**, và **Perfection Score** vào `PerfectionEngineModule` (`ports & adapters`). |
| **Rải rác luật mở khóa đặc quyền** (`mt-eco-core.js` + `mt-econ.js` + `v-rewards.js` + `v-world.js`) | Cũ dùng `highestRank` (`0%` đã mở đảo `32×32`); các câu lệnh `if (S.hiRank < ...)` nằm rải rác khắp giao diện web và 3D. Đổi sang 6 bậc **Privilege Tier** mỗi `20%` sẽ vỡ đồng loạt nếu không gom lại. | Gom toàn bộ quy tắc 6 bậc `20%`, kiểm tra hành động, thông điệp khóa kèm CTA dẫn về **Remedial Drill**, và móc giả lập kiểm thử (`10%..100%`) vào `PrivilegeGateModule` (`in-process`). |
| **Trộn lẫn lưu trữ chunk, cốt truyện và dựng hình Voxel** (`v-world.js` 2.354 dòng + `mt-voxel.js` 1.980 dòng + `mt-world-data.js`) | `v-world.js` vừa định nghĩa `LocalStore`/`CloudStore`, vừa quản lý HUD DOM, vừa điều phối nhiệm vụ, vừa nối mạng. Trong khi đó `mt-voxel.js` bị ngược dấu góc ngẩng chuột (`fix đảo chuột`: góc nhìn thứ nhất và thứ ba ngược chiều nhau). | Tách thành hai **deep modules** có **seam** sạch: `RealmMapRepositoryModule` (nén/lưu chunk, **Published Map**, **Showcase Map**, **Map Like**, **Hall of Fame Monument**) và `VoxelRealmModule` (Three.js PBR, camera chuẩn không đảo chuột, vật lý sinh tồn / **Creative Flight** / **Visit Mode**, 4 chương **Chronicles of the Knowledge Realm**). |
| **Khung giao diện toàn cục `window.App`** (`core.js`, `lucian-ui.js`, `ux.js`, 16 tệp `v-*.js`) | Các màn hình ghi đè CSS/DOM chéo nhau, phụ thuộc thứ tự thẻ `<script>` và biến toàn cục `App.state`. | Gom khung định tuyến, bố cục thích ứng, chế độ cô lập phòng thi (`body.focus`) và bộ phần tử tương tác **The Lively Math Workbench** vào `WorkbenchShellModule`. |

---

## 2. Sơ đồ Kiến trúc Đích (Target Deep-Module Graph)

```mermaid
flowchart TB
    subgraph UI["WorkbenchShellModule (UI & Routing)"]
        Views["Study, Exam, 10x Remedial, 3-Tab Leaderboard, Community, Teacher Views"]
        WorldHost["Knowledge Realm Viewport & Responsive HUD"]
    end

    subgraph Domain["Core Domain Deep Modules"]
        MC["MathCurriculumModule<br/>(in-process / local-substitutable)"]
        PE["PerfectionEngineModule<br/>(ports & adapters)"]
        PG["PrivilegeGateModule<br/>(in-process)"]
        LB["LeaderboardModule<br/>(ports & adapters)"]
    end

    subgraph Realm["3D Open-World Deep Modules"]
        VR["VoxelRealmModule<br/>(Three.js PBR + Web Audio + Input)"]
        RM["RealmMapRepositoryModule<br/>(ports & adapters)"]
    end

    subgraph External["Auxiliary Modules (mock seam)"]
        AI["AiTutorAndProctorModule"]
        SOC["CommunityDiscussionModule"]
    end

    subgraph Seams["Real Persistence Seams (3 Concrete Adapters Each)"]
        PS[("ProgressPersistenceSeam<br/>LocalAdapter | FirestoreAdapter | InMemoryAdapter")]
        RS[("RealmPersistenceSeam<br/>LocalAdapter | FirestoreAdapter | InMemoryAdapter")]
    end

    Views --> MC
    Views --> PE
    Views --> PG
    Views --> LB
    Views --> AI
    Views --> SOC

    WorldHost --> VR
    VR --> PG
    VR --> RM
    VR --> MC

    PE --> MC
    PE --> PG
    PE -.seam.-> PS
    LB -.seam.-> PS
    RM -.seam.-> RS
```

### Kỷ luật Đặt Seam (Seam Discipline)
Theo nguyên lý *"Một adapter là seam giả định; hai adapter trở lên mới là seam thật"*:
1. **`ProgressPersistenceSeam`** có **3 adapters thật**:
   - `LocalProgressAdapter`: Lưu IndexedDB / `localStorage` + xuất/nhập tệp sao lưu cho học sinh tự học ngoại tuyến.
   - `FirestoreProgressAdapter`: Giao dịch nguyên tử trên Cloud Firestore tuân thủ `firestore.rules` + `firestore.eco.rules` cho môi trường lớp học/thi đua nhiều người.
   - `InMemoryProgressAdapter`: Chạy kiểm thử tích hợp tức thời trong Node mà không cần trình duyệt hay mạng.
2. **`RealmPersistenceSeam`** có **3 adapters thật**:
   - `LocalRealmAdapter`: Lưu **Personal Plot** cục bộ + nạp sẵn danh mục **Showcase Maps** ngoại tuyến để kiểm thử/chơi **Visit Mode** không cần mạng.
   - `FirestoreRealmAdapter`: Lưu chunk có đánh số phiên bản, danh mục **Published Maps**, bộ đếm **Map Like**, và **Hall of Fame Monument** dùng chung.
   - `InMemoryRealmAdapter`: Dùng cho kiểm thử nén bản đồ, biên giới ô đất `16/32/64`, và quyền xuất bản.
3. **`PrivilegeGateModule`** và **`MathCurriculumModule`** là `in-process` / `local-substitutable`: **không tạo adapter giả tạo** bên ngoài; mọi bài kiểm thử gọi thẳng vào **interface** của chính **module** đó.

---

## 3. Thiết kế Chi tiết Từng Deep Module

### 3.1. `MathCurriculumModule` (`local-substitutable`)
- **Trách nhiệm ẩn bên trong Implementation:** Toàn bộ ngân hàng `seed.db` (696 câu), 26 **Lessons** (ưu tiên định dạng `v2` cho người mất gốc), 55 **Formulas** kèm nhãn xác minh, 210 câu **School Outline** Trường THPT Nguyễn Du (`img/dc/`, đối chiếu đáp án), bộ sinh câu hỏi tham số hóa tự kiểm chứng đáp án, bộ dựng hình học phẳng Oxy / không gian Oxyz, và máy tính mô phỏng Casio.
- **Interface tối giản (5 điểm vào):**
  1. `getCatalog()` → Cây chương trình Lớp 9–12, danh mục **Lessons**, **Formulas**, **School Outlines**, và mẫu **Mock Exam**.
  2. `composeExam(blueprint, seed)` → Đề thi hoàn chỉnh kèm bảng ma trận nhận thức và ghi chú thiếu hụt (nếu có).
  3. `generateRemedialQuestions(archetypeId, count, excludeFingerprints, seed)` → Sinh chính xác `count` câu hỏi mới, khác đề đã làm, được kiểm chứng số tự động của đúng **Question Archetype**.
  4. `gradeExamSubmission(examPaper, rawAnswers)` → Chấm xác định cho 4 dạng câu hỏi THPT 2025 (`mcq`, `tf` chấm lũy tiến 4 ý `0.1 / 0.25 / 0.5 / 1.0`, `short` dung sai số học, `essay` gắn nhãn tham khảo), trả về điểm thang 10, danh sách **Question Archetype** bị sai kèm trọng số câu lỗi, và lời giải từng bước.
  5. `verifyMathematicalExpression(claim)` → Kiểm tra tương đương đại số/số học phục vụ **AI Tutor** và hướng dẫn Casio.
- **Leverage & Locality:** Xóa bỏ hoàn toàn việc chặn `window.fetch('/api/...')` và 3 tầng vá chồng; mọi lỗi chấm điểm hay sinh câu hỏi cô lập tại một nơi duy nhất.

### 3.2. `PerfectionEngineModule` (`ports & adapters` qua `ProgressPersistenceSeam`)
- **Trách nhiệm ẩn bên trong Implementation:** Máy trạng thái **Exam Attempt** → **Pending Weakness** → **Remedial Drill** (`0/10..10/10`) → **Cleared Weakness** → **Perfected Exam**; tính toán **Exam Perfection Rate**, **Account Perfection Rate** (mẫu số sàn 5 **Qualifying Exams** phân biệt), **Perfection Score**, chuỗi chính xác liên tiếp (`accuracyStreak`), cũng như sổ cái bất biến cho **Perfect Points** và **World Materials**.
- **Interface tối giản (5 điểm vào):**
  1. `recordExamAttempt(learnerId, examPaper, rawAnswers, attemptMeta)` → Chấm bài qua `MathCurriculumModule`, kiểm tra điều kiện **Qualifying Exam**, khởi tạo/cập nhật các **Pending Weaknesses**, tính lại **Account Perfection Rate**, **Perfection Score**, và trả về `MasteryTransition` (chứa chênh lệch tỷ lệ, thay đổi **Privilege Tier**, phần thưởng **Perfect Points**).
  2. `openRemedialDrill(learnerId, weaknessId)` → Trả về trạng thái hiện tại (`k/10`) và lô câu hỏi mới không trùng lặp từ `MathCurriculumModule`.
  3. `submitRemedialStep(learnerId, weaknessId, questionInstance, answer)` → Chấm tức thì; nếu đúng thì tăng tiến độ lên `(k+1)/10` và tăng `accuracyStreak`; nếu sai thì giữ nguyên `k/10`, đặt `accuracyStreak = 0` và trả lời giải chi tiết; khi chạm `10/10` thì chuyển thành **Cleared Weakness**, nâng **Exam Perfection Rate** (lên `100%` nếu hết lỗi), cập nhật **Account Perfection Rate** & **Perfection Score**, và phát sự kiện mở khóa **Privilege Tier** nếu vượt mốc `20%`.
  4. `getLearnerMastery(learnerId)` → Ảnh chụp đầy đủ: **Account Perfection Rate**, **Perfection Score**, **Privilege Tier** hiện hành, danh sách **Qualifying Exams** kèm **Exam Perfection Rate**, hàng đợi **Pending Weaknesses** ưu tiên theo mức tăng tỷ lệ nhanh nhất, và số dư ví.
  5. `subscribe(learnerId, listener)` → Luồng cập nhật phản ứng cho thanh trạng thái toàn cục và HUD trong game.

### 3.3. `PrivilegeGateModule` (`in-process`)
- **Trách nhiệm ẩn bên trong Implementation:** Bảng luật chính xác của 6 bậc **Privilege Tier** (`0–19%, 20–39%, 40–59%, 60–79%, 80–99%, 100%`), bộ tạo thông điệp khóa tiếng Việt thân thiện gắn trực tiếp với **Pending Weakness** gần nhất của **Learner**, và chế độ ghi đè mô phỏng phục vụ QA (`10%, 30%, 50%, 70%, 90%, 100%`).
- **Interface tối giản (3 điểm vào):**
  1. `resolveGrant(accountPerfectionRate)` → Trả về `CapabilityGrant` bất biến quy định rõ: `tier` (`0..5`), `sandboxUnlocked`, `activePlotSize` (`0 | 16 | 32 | 64`), `canVisitMaps`, `canLikeMaps`, `canFlyCreative`, `canPublishMap`, `canPlacePortalsAndSignposts`, `unlockedBlockTiers`, `maxStoryChapter` (`0..4`), `canChallengeGuardianBoss`, `canPlaceHallOfFameMonument`, `allBlueprintsUnlocked`, `hasLegendAura`, `nextTierAtPct`, `remainingPctToNextTier`.
  2. `checkAccess(grant, requestedFeature, pendingWeaknesses)` → Trả về `{ allowed: true }` hoặc `{ allowed: false, requiredTier, requiredPct, headlineVi, actionUrl, recommendedWeakness }`.
  3. `setSimulationOverride(simulatedPctOrNull)` → Chỉ hoạt động ở chế độ kiểm thử / xem trước cục bộ; kích hoạt tính lại `CapabilityGrant` ngay lập tức mà không ghi bẩn dữ liệu thật.

### 3.4. `LeaderboardModule` (`ports & adapters` qua `ProgressPersistenceSeam`)
- **Trách nhiệm ẩn bên trong Implementation:** Truy vấn, hợp nhất, phân trang, lọc theo lớp/trường và xử lý đồng hạng xác định (deterministic tie-breaking) cho cả 3 bảng xếp hạng kèm huy hiệu **Privilege Tier** và **Legend Aura**.
- **Interface tối giản (2 điểm vào):**
  1. `queryBoard({ boardType, examTemplateId, schoolFilter, classFilter, limit, viewerId })` với `boardType` thuộc:
     - `'perfection'`: Xếp theo **Account Perfection Rate** giảm dần → **Perfection Score** giảm dần → thời điểm đạt mốc sớm hơn.
     - `'activity'`: Xếp theo tổng **Remedial Drills** đã xóa + tổng **Qualifying Exams** hoàn thành giảm dần → **Account Perfection Rate** giảm dần.
     - `'exam_highscore'`: Bắt buộc truyền `examTemplateId`; xếp theo điểm cao nhất thang 10 giảm dần → thời gian hoàn thành nhanh nhất (`durationSec` tăng dần) → trạng thái **Perfected Exam** (`100%` huy hiệu Hoàn hảo).
  2. `getProgressionBannerModel(learnerId)` → Dữ liệu thanh tiến trình trực quan hiển thị khoảng cách phần trăm từ vị trí hiện tại tới mốc `20%` **Privilege Tier** kế tiếp và gợi ý hành động ngắn nhất để lên bậc.

### 3.5. `RealmMapRepositoryModule` (`ports & adapters` qua `RealmPersistenceSeam`)
- **Trách nhiệm ẩn bên trong Implementation:** Mã hóa RLE + nén Base64URL cho lưới chunk `64×32×64`, định vị đồng tâm **Personal Plot** (`16×16` nằm tại `[24..39, 24..39]`, `32×32` tại `[16..47, 16..47]`, `64×64` tại `[0..63, 0..63]`), đóng băng bảo toàn khối ngoài biên khi tụt bậc ([ADR-0003](./adr/0003-current-perfection-rate-gating-with-non-destructive-downgrade.md)), quản lý danh mục **Showcase Maps** dựng sẵn, kiểm duyệt kích thước/chữ ký mã chia sẻ **Published Map**, bộ đếm **Map Like** một-người-một-lượt, và vị trí đặt **Hall of Fame Monument** tại sảnh chung.
- **Interface tối giản (6 điểm vào):**
  1. `loadPlotSession(learnerId, capabilityGrant)`
  2. `savePlotChanges(learnerId, deltaPatch, storyState, interactiveProps)`
  3. `serializeMapCode(learnerId, capabilityGrant)` / `parseMapCode(code)`
  4. `publishMap(learnerId, meta, capabilityGrant)` (yêu cầu `grant.canPublishMap === true`, tức `Tier 3+` `≥ 60%`)
  5. `browseVisitableMaps({ filter, viewerId })` (luôn trả về các **Showcase Maps** tuyển chọn kèm **Published Maps** từ cộng đồng)
  6. `toggleMapLike(viewerId, mapId, capabilityGrant)` & `upsertHallOfFameMonument(learnerId, monumentConfig, capabilityGrant)`

### 3.6. `VoxelRealmModule` (`in-process` Three.js Engine, Audio & Input)
- **Trách nhiệm ẩn bên trong Implementation:**
  - Bộ dựng chunk mặt khuất (greedy/culled face meshing) trên vật liệu PBR cách điệu, giả lập che khuất môi trường theo đỉnh (vertex AO), sương mù khí quyển theo chiều sâu, ánh sáng Mặt Trời / Mặt Trăng động có đổ bóng thời gian thực, bể đèn điểm nhấp nháy ấm cho đuốc/pha lê, và hệ thống hạt (mảnh vỡ khối, đom đóm, tia lửa chiến đấu) giữ vững ngân sách **60 FPS**.
  - Bộ tổng hợp âm thanh Web Audio không cần tệp ngoài (tiếng đào/đặt khối theo chất liệu, bước chân, gió ngày/đêm, chuông mở khóa chương truyện, nhạc chiến đấu **Guardian Boss**).
  - Bốn chế độ vận hành rõ ràng nhận lệnh từ `CapabilityGrant`: `hub_preview` (`Tier 0`), `survival` (`Tier 1+`), `visit` (`Tier 2+`), `creative_flight` (`Tier 3+`).
  - Toàn bộ chiến dịch 4 chương **Chronicles of the Knowledge Realm**, hệ thống biển chỉ dẫn (Signposts) & cổng dịch chuyển (Portals) ở `Tier 4`, trận đánh **Guardian Boss**, và khu trưng bày **Hall of Fame Monument** ở `Tier 5`.
- **Thiết kế sửa dứt điểm lỗi đảo chuột (`fix đảo chuột`):**
  - **Nguyên nhân gốc trong mã hiện tại:** Góc nhìn thứ nhất cập nhật `pitch -= my * 0.0026` rồi gán `camera.rotation.x = -pitch` (hai dấu trừ triệt tiêu làm đẩy chuột lên `my < 0` lại quay mặt xuống đất!), trong khi góc nhìn thứ ba cập nhật `pitch += my * 0.0026` theo chiều ngược lại.
  - **Quy ước chuẩn hóa duy nhất:** Định nghĩa `lookElevation` $\in [-1.35, +1.35]\text{ rad}$ là **góc ngẩng đường ngắm** (`> 0`: nhìn lên bầu trời; `< 0`: nhìn xuống mặt đất):
    $$\Delta\text{lookElevation} = (-m_y) \cdot \text{sensitivity} \cdot (\text{invertY} ? -1 : +1)$$
    - Mặc định `invertY = false`: đẩy chuột lên ($m_y < 0$) làm $\Delta\text{lookElevation} > 0$ → cả góc nhìn thứ nhất (`camera.rotation.x = +lookElevation` với thứ tự trục `'YXZ'`) lẫn góc nhìn thứ ba (hạ vị trí đặt máy quay sau vai nhân vật và nâng điểm nhìn mục tiêu theo $+\sin(\text{lookElevation})$) **đều ngẩng khung hình lên trời đồng nhất 100%**.
    - Cài đặt người dùng có nút gạt rõ ràng **"Đảo trục dọc chuột (Invert Y)"** và thanh trượt độ nhạy chuột lưu bền vững.
- **Interface tối giản (6 điểm vào):**
  1. `mountRealm(container, launchOptions)`
  2. `applyCapabilityGrant(grant, pendingWeaknesses)` (cập nhật nóng biên ô đất, thanh khối, trạng thái bay, cổng chương truyện và biểu ngữ CTA mà không khởi tạo lại ngữ cảnh WebGL)
  3. `switchPlayMode(mode)` (`'hub_preview' | 'survival' | 'creative_flight' | 'visit'`)
  4. `updateInputPreferences({ invertY, sensitivity, firstPerson, reducedMotion, muted })`
  5. `getDiagnostics()` / `getTestHooks()` (phục vụ kiểm thử tự động và giả lập tỷ lệ hoàn hảo)
  6. `destroyRealm()`

### 3.7. `WorkbenchShellModule` & Các Module Phụ trợ (`IdentityAuthModule`, `AiTutorAndProctorModule`, `CommunityDiscussionModule`)
- **Trách nhiệm ẩn bên trong Implementation:**
  - Triển khai trọn vẹn ngôn ngữ thiết kế **"The Lively Math Workbench"** (`DESIGN.md`: phông Be Vietnam Pro, bảng màu Cobalt `#2550D6` + Emerald `#0D8A72`, đối xứng Sáng/Tối tuyệt đối qua một nguồn biến `--ux-*`, cô lập phòng thi `body.focus`, và ngân sách tắt kính mờ trên di động `< 900px`).
  - Đóng gói các phần tử tương tác Lucian UX/UI tinh chỉnh (`#417` thanh bên thu gọn 3 nhóm × 4 mục, `#429` hộp tìm kiếm `Ctrl K` bỏ dấu tiếng Việt, `#416` thanh chuyển tab lò xo cho 3 bảng **Leaderboard**, `#435` thông báo xếp chồng vuốt ngang, `#403/#404/#401` biểu mẫu xác thực nhãn nổi, `#440` trạng thái trống minh họa).
  - Tải lười (lazy-load) các tài nguyên nặng: WebAssembly SQLite chỉ nạp khi mở ngân hàng đề, Three.js chỉ nạp khi mở **Knowledge Realm**, và MediaPipe Pose chỉ nạp khi bật giám sát thi hoặc công cụ phân tích dấu hiệu.

---

## 4. Giao thức Kết nối Sạch giữa Web App và 3D Game (Study-to-Game Seam)

**VoxelRealmModule** hoàn toàn **không biết** đến bảng điểm, câu hỏi vừa làm sai, hay cơ sở dữ liệu đám mây. Mọi giao tiếp đi qua đúng 3 hợp đồng dữ liệu phẳng:

1. **Chiều Học tập → Game (`CapabilityGrant` + `WeaknessPrompt`):**
   - Mỗi khi `PerfectionEngineModule` phát ra thay đổi **Account Perfection Rate** (hoặc QA gọi `PrivilegeGateModule.setSimulationOverride(pct)`), `WorkbenchShellModule` truyền `CapabilityGrant` mới xuống `VoxelRealmModule.applyCapabilityGrant(grant, topWeakness)`.
   - Nếu người học bấm vào khối bị khóa, nút **Creative Flight** khi `< 60%`, nút **Published Map** khi `< 60%`, hay cổng **Chương 3** khi đang ở `45%`, `VoxelRealmModule` hiển thị hộp thoại khóa ngay trong HUD kèm nút **"Khắc phục ngay lỗ hổng [Tên dạng bài] (cần 10 câu đúng) → Tăng lên [X]%"** chuyển mượt về màn hình **Remedial Drill** mà không làm mất tiến độ lưu thế giới.
2. **Chiều Game → Học tập (`WorldAnchorMathTrial`):**
   - Khi người chơi kích hoạt một **World Anchor** trong **Chronicles of the Knowledge Realm**, `VoxelRealmModule` yêu cầu 3 câu hỏi toán kiểm chứng từ `MathCurriculumModule` tương ứng cấp chương, chấm qua cùng bộ chấm chuẩn, và báo kết quả hoàn thành nhiệm vụ về `PerfectionEngineModule` để cộng **World Materials** hợp lệ.
3. **Chiều Game ↔ Cộng đồng (`PublishedMapSnapshot`):**
   - Xuất bản bản đồ (`Tier 3+`), duyệt danh sách **Showcase Maps** / **Published Maps** (`Tier 2+`), thả **Map Like** (`Tier 2+`) và dựng **Hall of Fame Monument** (`Tier 5`) đều đi qua `RealmMapRepositoryModule` với kiểm tra quyền kép tại `PrivilegeGateModule` (phía giao diện) và `firestore.eco.rules` (phía đám mây).

---

## 5. Chiến lược Chuyển đổi An toàn (Expand–Contract Migration)

Vì việc thay thế 35 tệp toàn cục `window.*` có bán kính ảnh hưởng toàn bộ ứng dụng, quá trình triển khai tuân theo chiến lược **Expand–Contract** kết hợp các lát cắt dọc (**Tracer Bullets**):

1. **Pha Expand (Mở rộng song song):** Dựng cấu trúc ES Modules mới (`src/domain/`, `src/curriculum/`, `src/realm/`, `src/shell/`, `src/adapters/`) cùng quy trình đóng gói tĩnh bằng Vite giữ nguyên khả năng triển khai miễn phí trên Vercel / GitHub Pages, trong khi các đường dẫn cũ vẫn chạy xanh bộ kiểm thử hiện hữu.
2. **Pha Vertical Slices (Cắt dọc từng tính năng hoàn chỉnh):** Lần lượt chuyển từng luồng hoàn chỉnh từ đầu đến cuối (Sửa đảo chuột camera → Nội dung Toán & Làm đề → Vòng lặp **Pending Weakness** & `10x` **Remedial Drill** → Cổng 6 bậc **Privilege Tier** → 3 bảng **Leaderboard** → Mở rộng ô đất / **Visit Mode** / **Creative Flight** / **Published Map** → Chiến dịch 4 chương & **Guardian Boss** & **Hall of Fame Monument** → Gia sư AI, Giám sát thi, Diễn đàn & Quản trị Giáo viên).
3. **Pha Contract (Thu gọn nợ kỹ thuật):** Sau khi toàn bộ tuyến định tuyến đã chạy trên các **deep modules** mới và vượt qua toàn bộ kiểm thử tích hợp + Playwright 6 bậc, gỡ bỏ `static-boot.js` chặn `window.fetch`, gỡ bỏ chuỗi vá chồng `MTExt`/`MTND`, và xóa các tệp mỏng thừa.
