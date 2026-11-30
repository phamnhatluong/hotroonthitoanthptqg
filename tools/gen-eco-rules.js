// Sinh firestore.eco.rules từ js/mt-eco-core.js (một nguồn số liệu duy nhất). Chạy: node tools/gen-eco-rules.js
// Kiểm tra đồng bộ: node tests/eco-rules-sync.js
const fs = require('fs'), path = require('path'); const E = require('../js/mt-eco-core.js');
function build() {
  const earn = Object.entries(E.EARN);
  const ppMap = earn.filter(([, r]) => r.cur === 'pp').map(([k, r]) => `'${k}': ${r.amount}`).join(', ');
  const wmMap = earn.filter(([, r]) => r.cur === 'wm').map(([k, r]) => `'${k}': ${r.amount}`).join(', ');
  const list = (sc) => earn.filter(([, r]) => r.scope === sc).map(([k]) => `'${k}'`).join(', ');
  const daily2 = earn.filter(([, r]) => r.scope === 'daily' && r.cap === 2).map(([k]) => `'${k}'`).join(', ');
  const daily1 = earn.filter(([, r]) => r.scope === 'daily' && (r.cap || 1) === 1).map(([k]) => `'${k}'`).join(', ');
  const priced = E.ITEMS.filter((i) => i.price.pp > 0);
  const price = priced.map((i) => `'${i.id}': ${i.price.pp}`).join(', ');
  const minRank = priced.map((i) => `'${i.id}': ${i.minRank}`).join(', ');
  const grants = E.ITEMS.filter((i) => i.grant).map((i) => `'${i.id}'`).join(', ');
  const upg = []; Object.entries(E.UPGRADES).forEach(([k, u]) => u.levels.forEach((l, i) => { if (i > 0) upg.push(`'${k}:${i + 1}': ${l.wm}`); }));
  const slots = ['frame', 'nameplate', 'background', 'effect', 'theme', 'badge', 'title', 'skin', 'pet', 'fx'];
  const slotOwn = slots.map((s) => `(!('${s}' in e) || (e.${s} is string && exists(/databases/$(database)/documents/eco/$(uid)/inventory/$(e.${s}))))`).join('\n          && ');
  const DB = '/databases/$(database)/documents';
  return `// ===================================================================================================================
// ECO — KINH TẾ (PP/WM) + THẾ GIỚI. FILE NÀY ĐƯỢC SINH TỰ ĐỘNG từ js/mt-eco-core.js bằng tools/gen-eco-rules.js. ĐỪNG SỬA TAY.
// Cách dùng: dán TOÀN BỘ các khối "match /eco...", "match /ecoPublic...", "match /worlds...", "match /worldReports..." bên dưới vào
// trong khối  match /databases/{database}/documents { ... }  của firestore.rules hiện có, TRƯỚC dòng chặn mặc định
// "match /{document=**} { allow read, write: if false; }", rồi Publish. Cần hàm signedIn() và isAdmin() đã có sẵn trong file gốc.
// Rules chưa được chạy thử bằng Firebase Emulator trong môi trường phát triển (không có mạng) — hãy thử trên dự án Firebase thử trước.
// ===================================================================================================================

    // ----- Hàm dùng chung (đặt trong khối documents) -----
    function ecoDayNow() { return request.time.year() * 10000 + request.time.month() * 100 + request.time.day(); }
    function ecoWeekNow() { return math.floor((math.floor(request.time.toMillis() / 86400000) - 4) / 7); }
    function ecoSeasonNow() { return 'S' + string(int(math.floor(request.time.toMillis() / (86400000 * ${E.SEASON_DAYS})))); }
    function ecoPPAmt(s) { return {${ppMap}}.get(s, 0); }
    function ecoWMAmt(s) { return {${wmMap}}.get(s, 0); }
    function ecoPrice(i) { return {${price}}.get(i, 0); }
    function ecoMinRank(i) { return {${minRank}}.get(i, 99); }
    function ecoUpgCost(k) { return {${upg.join(', ')}}.get(k, -1); }
    function ecoHiRank(u) { return exists(${DB}/ecoPublic/$(u)) ? get(${DB}/ecoPublic/$(u)).data.get('hiRank', 1) : 1; }

    // ----- Ví: chỉ đổi khi CÙNG giao dịch tạo đúng một dòng sổ cái mới; số dư không âm; PP mùa/tổng chỉ tăng theo khoản thu -----
    match /eco/{uid} {
      function me() { return request.auth != null && request.auth.uid == uid; }
      function lpath(id) { return /databases/$(database)/documents/eco/$(uid)/ledger/$(id); }
      function walletUpdateOk() {
        let a = request.resource.data; let b = resource.data;
        return a.keys().hasOnly(['pp', 'wm', 'ppTotal', 'ppSeason', 'season', 'lastTx', 'updatedAt', 'createdAt'])
          && a.lastTx is string && a.lastTx != b.lastTx && existsAfter(lpath(a.lastTx)) && !exists(lpath(a.lastTx))
          && a.pp == b.pp + getAfter(lpath(a.lastTx)).data.dpp && a.wm == b.wm + getAfter(lpath(a.lastTx)).data.dwm
          && a.pp >= 0 && a.wm >= 0
          && a.ppTotal == b.ppTotal + (getAfter(lpath(a.lastTx)).data.dpp > 0 ? getAfter(lpath(a.lastTx)).data.dpp : 0)
          && a.season == ecoSeasonNow()
          && a.ppSeason == (b.season == a.season ? b.ppSeason : 0) + (getAfter(lpath(a.lastTx)).data.dpp > 0 ? getAfter(lpath(a.lastTx)).data.dpp : 0)
          && a.createdAt == b.createdAt;
      }
      allow read: if me();
      allow create: if me() && request.resource.data.keys().hasOnly(['pp', 'wm', 'ppTotal', 'ppSeason', 'season', 'lastTx', 'updatedAt', 'createdAt'])
        && request.resource.data.pp == 0 && request.resource.data.wm == 0 && request.resource.data.ppTotal == 0 && request.resource.data.ppSeason == 0
        && request.resource.data.lastTx == '' && request.resource.data.season is string && request.resource.data.season.matches('^S[0-9]{1,6}$');
      allow update: if me() && walletUpdateOk();

      // Sổ cái bất biến: tạo một lần (id = nguồn:khóa nên nhận lặp/mua lặp là tạo trùng id ⇒ bị từ chối). Số tiền và hạn mức do bảng ở trên quyết định.
      match /ledger/{id} {
        function earnKeyOk(d) {
          return (d.src in [${list('once')}] && d.key.matches('^[a-z0-9_.-]{1,60}$'))
            || (d.src in [${daily1}] && d.key == string(ecoDayNow()) + ':1')
            || (d.src in [${daily2}] && (d.key == string(ecoDayNow()) + ':1' || d.key == string(ecoDayNow()) + ':2'))
            || (d.src in [${list('weekly')}] && d.key == 'W' + string(ecoWeekNow()));
        }
        function earnOk(d) {
          return ((ecoPPAmt(d.src) > 0 && d.dpp == ecoPPAmt(d.src) && d.dwm == 0) || (ecoWMAmt(d.src) > 0 && d.dwm == ecoWMAmt(d.src) && d.dpp == 0)) && earnKeyOk(d);
        }
        function shopOk(d) {
          return d.src == 'shop' && d.key == d.ref && ecoPrice(d.ref) > 0 && d.dpp == -ecoPrice(d.ref) && d.dwm == 0
            && ecoHiRank(uid) >= ecoMinRank(d.ref)
            && existsAfter(/databases/$(database)/documents/eco/$(uid)/inventory/$(d.ref)) && !exists(/databases/$(database)/documents/eco/$(uid)/inventory/$(d.ref));
        }
        function upgOk(d) { return d.src == 'upg' && d.dpp == 0 && ecoUpgCost(d.key) >= 0 && d.dwm == -ecoUpgCost(d.key); }
        function txOk(d) {
          return d.keys().hasOnly(['src', 'key', 'dpp', 'dwm', 'ref', 'desc', 'at']) && d.src is string && d.key is string && d.dpp is int && d.dwm is int && d.at is int
            && d.ref is string && d.ref.size() <= 80 && d.desc is string && d.desc.size() <= 140 && id == d.src + ':' + d.key
            && (earnOk(d) || shopOk(d) || upgOk(d));
        }
        allow read: if me();
        allow create: if me() && txOk(request.resource.data);
      }
      // Kho đồ: chỉ tạo được khi có dòng sổ cái mua tương ứng cùng giao dịch, hoặc vật phẩm độc quyền cấp bậc cao nhất. Không sửa/xóa (quyền sở hữu lâu dài).
      match /inventory/{item} {
        allow read: if me();
        allow create: if me() && request.resource.data.keys().hasOnly(['item', 'cat', 'at', 'paidPP', 'paidWM', 'granted']) && request.resource.data.item == item
          && ((existsAfter(/databases/$(database)/documents/eco/$(uid)/ledger/$('shop:' + item)) && !exists(/databases/$(database)/documents/eco/$(uid)/ledger/$('shop:' + item)))
              || (item in [${grants}] && ecoHiRank(uid) >= 6));
      }
      // Mastery: không bao giờ hạ từ "mastered"; không xóa (lịch sử làm chủ được giữ).
      match /mastery/{k} {
        allow read: if me();
        allow create, update: if me() && request.resource.data.keys().hasOnly(['skill', 'state', 'tries', 'lastR1', 'lastR2', 'lastAt', 'since', 'masteredAt'])
          && request.resource.data.skill is string && request.resource.data.skill.replace('/', '__') == k
          && request.resource.data.state in ['none', 'r1', 'mastered'] && request.resource.data.tries is int && request.resource.data.tries >= 1
          && (resource == null || resource.data.state != 'mastered' || request.resource.data.state == 'mastered');
      }
      // Nhật ký học tập bất biến (bài thi / vòng Mastery / ảnh chụp PR theo ngày).
      match /events/{id} {
        allow read: if me();
        allow create: if me() && id.matches('^(exam|mc|pr|visit):.{1,120}$') && request.resource.data.k in ['exam', 'mc', 'pr', 'visit']
          && request.resource.data.at is int && request.resource.data.keys().size() <= 20
          && (!('skills' in request.resource.data) || request.resource.data.skills.size() <= 40) && (!('weak' in request.resource.data) || request.resource.data.weak.size() <= 12);
      }
      match /seasons/{s} { allow read: if me(); allow create: if me() && s.matches('^S[0-9]{1,6}$') && request.resource.data.keys().hasOnly(['season', 'pp', 'at']); }
      match /friends/{f} { allow read, create, delete: if me() && f != uid; }
      match /story/{d} { allow read: if me(); allow create, update: if me() && d == 'progress' && request.resource.data.keys().size() <= 40; }
      match /study/{d} {
        allow read: if me();
        allow create, update: if me() && d == 'perfection'
          && request.resource.data.uid == uid
          && request.resource.data.accountPerfectionRate is number
          && request.resource.data.accountPerfectionRate >= 0
          && request.resource.data.accountPerfectionRate <= 100
          && request.resource.data.perfectionScore is int
          && request.resource.data.perfectionScore >= 0
          && request.resource.data.tier in [0, 1, 2, 3, 4, 5];
      }
    }

    // ----- Tiến trình người chơi hợp nhất (Single Source of Truth: users/{uid}/progress/main) -----
    function validUserProgress(d, u) {
      return d.keys().hasOnly(['uid', 'meta', 'story', 'playerState', 'mathProgress', 'worldEdits'])
        && d.uid == u
        && d.meta is map
        && d.meta.schemaVersion == 1
        && d.meta.displayName is string && d.meta.displayName.size() <= 80
        && d.meta.deviceType in ['mobile', 'desktop']
        && d.story is map
        && d.story.currentDimension in ['overworld', 'nether', 'end', 'dragon_arena']
        && d.story.unlockedChapters is list && d.story.unlockedChapters.size() <= 6
        && d.story.destroyedCrystals is list && d.story.destroyedCrystals.size() <= 40
        && d.story.enderDragonDefeated is bool
        && d.playerState is map
        && d.playerState.privilegeTier in [0, 20, 40, 60, 80, 100]
        && d.playerState.selectedHotbarSlot is int && d.playerState.selectedHotbarSlot >= 0 && d.playerState.selectedHotbarSlot <= 8
        && d.mathProgress is map
        && d.mathProgress.perfectionRate is number && d.mathProgress.perfectionRate >= 0 && d.mathProgress.perfectionRate <= 100
        && d.mathProgress.totalAttempts is int && d.mathProgress.totalAttempts >= 0
        && d.worldEdits is map && d.worldEdits.keys().size() <= 8;
    }
    match /users/{uid}/progress/{docId} {
      allow read: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null
        && request.auth.uid == uid
        && docId == 'main'
        && validUserProgress(request.resource.data, uid);
      allow delete: if isAdmin();
    }

    // ----- Study-to-Unlock: Bảng xếp hạng 3 tab, Bản đồ chia sẻ (Bậc 3 >= 60%) & Đài Danh Vọng (Bậc 5 = 100%) -----
    function studyRate(u) {
      return exists(${DB}/users/$(u)/progress/main)
        ? get(${DB}/users/$(u)/progress/main).data.mathProgress.get('perfectionRate', 0)
        : (exists(${DB}/eco/$(u)/study/perfection)
          ? get(${DB}/eco/$(u)/study/perfection).data.get('accountPerfectionRate', 0)
          : (exists(${DB}/ecoPublic/$(u)) ? get(${DB}/ecoPublic/$(u)).data.get('pr', 0) : 0));
    }
    match /studyPublic/{uid} {
      allow read: if signedIn();
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.uid == uid
        && request.resource.data.accountPerfectionRate is number
        && request.resource.data.accountPerfectionRate >= 0
        && request.resource.data.accountPerfectionRate <= 100
        && request.resource.data.perfectionScore is int
        && request.resource.data.perfectionScore >= 0;
    }
    match /publishedMaps/{mapId} {
      allow read: if signedIn();
      allow create, update: if request.auth != null
        && request.resource.data.ownerId == request.auth.uid
        && studyRate(request.auth.uid) >= 60
        && request.resource.data.snapshotCode is string
        && request.resource.data.snapshotCode.size() <= 250000;
      match /likes/{u} {
        allow read: if signedIn();
        allow create, delete: if request.auth != null && request.auth.uid == u && studyRate(u) >= 40;
      }
    }
    match /hallOfFame/{uid} {
      allow read: if signedIn();
      allow create, update: if request.auth != null && request.auth.uid == uid
        && studyRate(uid) >= 100
        && request.resource.data.ownerId == uid
        && request.resource.data.inscription is string
        && request.resource.data.inscription.size() <= 140;
    }

    // ----- Hồ sơ công khai (bảng xếp hạng + đồ đang trang bị). PP mùa PHẢI khớp ví; chỉ trang bị đồ đang sở hữu; cấp bậc cao nhất không giảm. -----
    match /ecoPublic/{uid} {
      function me() { return request.auth != null && request.auth.uid == uid; }
      function eqOk(e) {
        return e is map && e.keys().hasOnly(['frame', 'nameplate', 'background', 'effect', 'theme', 'badge', 'title', 'skin', 'pet', 'fx'])
          && ${slotOwn};
      }
      function pubOk(a) {
        return a.keys().hasOnly(['uid', 'hidden', 'name', 'className', 'school', 'pr', 'rank', 'hiRank', 'mastered', 'ppSeason', 'season', 'attempts', 'best10', 'equipped', 'updatedAt'])
          && a.uid == uid && a.hidden is bool && eqOk(a.equipped)
          && (a.hidden == true || (a.name is string && a.name.size() <= 80 && a.className is string && a.className.size() <= 40 && a.school is string && a.school.size() <= 100
            && a.pr is number && a.pr >= 0 && a.pr <= 100 && a.rank is int && a.rank >= 1 && a.rank <= 6 && a.hiRank is int && a.hiRank >= a.rank && a.hiRank <= 6
            && a.mastered is int && a.mastered >= 0 && a.mastered <= ${E.SKILLS.length} && a.attempts is int && a.attempts >= 0 && a.attempts <= 100000 && a.best10 is number && a.best10 >= 0 && a.best10 <= 10
            && a.season == ecoSeasonNow() && exists(/databases/$(database)/documents/eco/$(uid))
            && a.ppSeason == (get(/databases/$(database)/documents/eco/$(uid)).data.season == a.season ? get(/databases/$(database)/documents/eco/$(uid)).data.ppSeason : 0)));
      }
      allow read: if signedIn();
      allow create: if me() && pubOk(request.resource.data);
      allow update: if me() && pubOk(request.resource.data) && (!('hiRank' in resource.data) || !('hiRank' in request.resource.data) || request.resource.data.hiRank >= resource.data.hiRank);
    }

    // ----- Thế giới: mặc định RIÊNG TƯ. Công khai cần cấp Nhà kiến tạo (3); cộng tác viên cần cấp Kiến trúc sư (4). Khách chỉ đọc. -----
    match /worlds/{owner} {
      function isOwner() { return request.auth != null && request.auth.uid == owner; }
      function wpath(p) { return /databases/$(database)/documents/worlds/$(owner)/$(p); }
      function blockedMe() { return exists(wpath('blocked/' + request.auth.uid)); }
      function hasCollab() { return exists(wpath('collab/' + request.auth.uid)); }
      function levelOk(a, b, field, key) {
        return a[field] is int && a[field] >= 1 && a[field] <= 3
          && (a[field] == b[field] || (a[field] == b[field] + 1 && existsAfter(/databases/$(database)/documents/eco/$(owner)/ledger/$('upg:' + key + ':' + string(a[field])))
            && !exists(/databases/$(database)/documents/eco/$(owner)/ledger/$('upg:' + key + ':' + string(a[field]))) && ecoHiRank(owner) >= (a[field] == 2 ? 2 : 3)));
      }
      function worldKeysOk(a) {
        return a.keys().hasOnly(['uid', 'ownerName', 'name', 'desc', 'mode', 'islandLevel', 'buildLevel', 'blocks', 'theme', 'spawn', 'challenge', 'createdAt', 'updatedAt', 'ver'])
          && a.uid == owner && a.name is string && a.name.size() <= 40 && a.mode in ['private', 'friends', 'public']
          && (a.mode != 'public' || ecoHiRank(owner) >= 3) && a.blocks is int && a.blocks >= 0 && a.blocks <= 16000 && (!('desc' in a) || a.desc.size() <= 200);
      }
      allow get: if isOwner() || (request.auth != null && !blockedMe() && (resource.data.mode == 'public' || hasCollab()));
      allow list: if request.auth != null && resource.data.mode == 'public';
      allow create: if isOwner() && worldKeysOk(request.resource.data) && request.resource.data.islandLevel == 1 && request.resource.data.buildLevel == 1 && request.resource.data.mode == 'private';
      allow update: if isOwner() && worldKeysOk(request.resource.data) && levelOk(request.resource.data, resource.data, 'islandLevel', 'island_size') && levelOk(request.resource.data, resource.data, 'buildLevel', 'build_limit');
      allow delete: if false;

      function wdata() { return get(/databases/$(database)/documents/worlds/$(owner)).data; }
      function canView() { return isOwner() || (request.auth != null && !blockedMe() && (wdata().mode == 'public' || hasCollab())); }
      // Chunk: có số phiên bản v tăng đúng 1 mỗi lần ghi (xung đột ⇒ ghi bị từ chối, trình duyệt tải lại và áp lại thay đổi). Cộng tác viên chỉ ghi trong vùng được cấp.
      match /chunks/{cid} {
        function inRegion(d) {
          let c = get(/databases/$(database)/documents/worlds/$(owner)/collab/$(request.auth.uid)).data;
          return c.role == 'builder' && d.cx >= c.cx0 && d.cx <= c.cx1 && d.cz >= c.cz0 && d.cz <= c.cz1 && ecoHiRank(owner) >= 4;
        }
        function chunkOk(d) {
          return d.keys().hasOnly(['cx', 'cz', 'd', 'n', 'v', 'at', 'by']) && d.cx is int && d.cz is int && d.cx >= 0 && d.cx < 4 && d.cz >= 0 && d.cz < 4
            && cid == string(d.cx) + '_' + string(d.cz) && d.d is string && d.d.size() <= 200000 && d.n is int && d.n >= 0 && d.n <= 8192
            && d.by == request.auth.uid && (isOwner() || (hasCollab() && inRegion(d)));
        }
        allow read: if canView();
        allow create: if request.auth != null && chunkOk(request.resource.data) && request.resource.data.v == 1;
        allow update: if request.auth != null && chunkOk(request.resource.data) && request.resource.data.v == resource.data.v + 1;
        allow delete: if false;
      }
      match /versions/{slot} { allow read, write: if isOwner() && slot in ['1', '2', '3', '4', '5'] && request.resource.data.keys().hasOnly(['at', 'name', 'chunks']); }
      match /collab/{u} {
        allow read: if isOwner() || (request.auth != null && request.auth.uid == u);
        allow create, update: if isOwner() && ecoHiRank(owner) >= 4 && u != owner && request.resource.data.keys().hasOnly(['uid', 'name', 'role', 'cx0', 'cz0', 'cx1', 'cz1', 'at'])
          && request.resource.data.role in ['visitor', 'builder'] && request.resource.data.uid == u;
        allow delete: if isOwner();
      }
      match /blocked/{u} { allow read, write: if isOwner() && u != owner; }
      match /visits/{u} { allow read: if isOwner(); allow create, update: if request.auth != null && request.auth.uid == u && u != owner && canView() && request.resource.data.keys().hasOnly(['uid', 'name', 'at', 'count']); }
      match /likes/{u} { allow read: if request.auth != null; allow create, delete: if request.auth != null && request.auth.uid == u && u != owner && canView(); }
      match /reviews/{u} {
        allow read: if request.auth != null;
        allow create, update: if request.auth != null && request.auth.uid == u && u != owner && canView() && request.resource.data.keys().hasOnly(['uid', 'name', 'design', 'creativity', 'math', 'at'])
          && request.resource.data.design in [1, 2, 3, 4, 5] && request.resource.data.creativity in [1, 2, 3, 4, 5] && request.resource.data.math in [1, 2, 3, 4, 5];
        allow delete: if request.auth != null && request.auth.uid == u;
      }
    }
    match /worldReports/{id} {
      allow create: if request.auth != null && request.resource.data.keys().hasOnly(['worldUid', 'reporter', 'reason', 'note', 'at']) && request.resource.data.reporter == request.auth.uid
        && request.resource.data.reason is string && request.resource.data.reason.size() <= 60 && request.resource.data.note is string && request.resource.data.note.size() <= 300;
      allow read, delete: if isAdmin();
    }

    // ----- Đề cương, Ma trận, Đề thi tải lên / AI sinh & Lịch sử làm lại (user_outlines, user_exams, exam_attempts) -----
    function validMaterialChunk(d) {
      return d.keys().hasOnly(['idx', 'items', 'ownerId', 'updatedAt'])
        && d.idx is int && d.idx >= 0 && d.idx <= 50
        && d.items is list && d.items.size() <= 200
        && d.ownerId is string && d.ownerId.size() <= 120;
    }
    function validUserOutline(d, id) {
      return d.keys().hasOnly(['id', 'ownerId', 'ownerName', 'title', 'grade', 'sourceFilename', 'visibility', 'questionCount', 'matrix', 'questionsInline', 'chunkCount', 'createdAt', 'updatedAt'])
        && d.id == id
        && d.ownerId is string && d.ownerId.size() <= 120
        && d.ownerName is string && d.ownerName.size() <= 80
        && d.title is string && d.title.size() >= 1 && d.title.size() <= 140
        && d.grade in [9, 10, 11, 12]
        && d.visibility in ['private', 'public']
        && d.questionCount is int && d.questionCount >= 1 && d.questionCount <= 1000
        && d.matrix is map
        && d.questionsInline is list && d.questionsInline.size() <= 400
        && d.chunkCount is int && d.chunkCount >= 0 && d.chunkCount <= 50;
    }
    function validUserExam(d, id) {
      return d.keys().hasOnly(['id', 'ownerId', 'ownerName', 'title', 'grade', 'durationMin', 'maxScore', 'sourceType', 'parentOutlineId', 'parentExamId', 'matrixSnapshot', 'scoring', 'visibility', 'questionCount', 'aiModel', 'repairedAttempts', 'shortfalls', 'relaxed', 'questionsInline', 'chunkCount', 'createdAt', 'updatedAt'])
        && d.id == id
        && d.ownerId is string && d.ownerId.size() <= 120
        && d.ownerName is string && d.ownerName.size() <= 80
        && d.title is string && d.title.size() >= 1 && d.title.size() <= 140
        && d.grade in [9, 10, 11, 12]
        && d.durationMin is int && d.durationMin >= 5 && d.durationMin <= 240
        && d.maxScore is number && d.maxScore > 0 && d.maxScore <= 100
        && d.sourceType in ['uploaded_exam', 'assembled_from_outline', 'ai_generated', 'official_school_exam']
        && d.visibility in ['private', 'public']
        && d.questionCount is int && d.questionCount >= 1 && d.questionCount <= 400
        && d.matrixSnapshot is map
        && d.questionsInline is list && d.questionsInline.size() <= 400
        && d.chunkCount is int && d.chunkCount >= 0 && d.chunkCount <= 50;
    }
    function validExamAttempt(d, id) {
      return d.keys().hasOnly(['id', 'uid', 'userName', 'examId', 'sqlExamId', 'sqlAttemptId', 'examTitle', 'sourceType', 'mode', 'score', 'maxScore', 'score10', 'correctCount', 'totalQuestions', 'durationSec', 'answersSummary', 'wrongQuestionIds', 'startedAt', 'submittedAt', 'createdAt'])
        && d.id == id
        && d.uid == request.auth.uid
        && d.examId is string && d.examId.size() <= 140
        && d.examTitle is string && d.examTitle.size() <= 160
        && d.score10 is number && d.score10 >= 0 && d.score10 <= 10
        && d.durationSec is int && d.durationSec >= 1
        && d.answersSummary is list && d.answersSummary.size() <= 100
        && d.wrongQuestionIds is list && d.wrongQuestionIds.size() <= 100;
    }
    function validExamSolver(d, solverUid, examId) {
      return d.keys().hasOnly(['uid', 'examId', 'userName', 'bestScore10', 'lastScore10', 'bestDurationSec', 'correctCount', 'totalQuestions', 'attemptsCount', 'updatedAt'])
        && d.uid == solverUid
        && d.examId == examId
        && d.userName is string && d.userName.size() >= 1 && d.userName.size() <= 80
        && d.bestScore10 is number && d.bestScore10 >= 0 && d.bestScore10 <= 10
        && d.lastScore10 is number && d.lastScore10 >= 0 && d.lastScore10 <= 10
        && d.bestDurationSec is int && d.bestDurationSec >= 1 && d.bestDurationSec <= 86400
        && d.correctCount is int && d.correctCount >= 0 && d.correctCount <= 400
        && d.totalQuestions is int && d.totalQuestions >= 1 && d.totalQuestions <= 400
        && d.attemptsCount is int && d.attemptsCount >= 1 && d.attemptsCount <= 100000
        && d.updatedAt is int;
    }
    match /user_outlines/{outlineId} {
      allow read: if resource.data.visibility == 'public' || (signedIn() && (resource.data.ownerId == request.auth.uid || isAdmin()));
      allow create: if signedIn() && request.resource.data.ownerId == request.auth.uid && validUserOutline(request.resource.data, outlineId);
      allow update: if signedIn() && resource.data.ownerId == request.auth.uid && request.resource.data.ownerId == request.auth.uid && validUserOutline(request.resource.data, outlineId);
      allow delete: if signedIn() && (resource.data.ownerId == request.auth.uid || isAdmin());
      match /chunks/{chunkId} {
        allow read: if get(${DB}/user_outlines/$(outlineId)).data.visibility == 'public' || (signedIn() && (get(${DB}/user_outlines/$(outlineId)).data.ownerId == request.auth.uid || isAdmin()));
        allow create, update: if signedIn() && request.resource.data.ownerId == request.auth.uid
          && (!exists(${DB}/user_outlines/$(outlineId)) || get(${DB}/user_outlines/$(outlineId)).data.ownerId == request.auth.uid)
          && validMaterialChunk(request.resource.data);
        allow delete: if signedIn() && (resource.data.ownerId == request.auth.uid || isAdmin());
      }
    }
    match /user_exams/{examId} {
      allow read: if resource.data.visibility == 'public' || resource.data.sourceType == 'official_school_exam' || (signedIn() && (resource.data.ownerId == request.auth.uid || isAdmin()));
      allow create: if signedIn() && validUserExam(request.resource.data, examId)
        && ((request.resource.data.sourceType != 'official_school_exam' && request.resource.data.ownerId == request.auth.uid)
          || (examId == 'official_nguyendu_gk1_2026_2027' && request.resource.data.sourceType == 'official_school_exam' && request.resource.data.visibility == 'public' && request.resource.data.title == 'Đề thi giữa kì lớp 12 trường THPT Nguyễn Du năm học 2026-2027')
          || isAdmin());
      allow update: if signedIn() && validUserExam(request.resource.data, examId)
        && ((resource.data.sourceType != 'official_school_exam' && resource.data.ownerId == request.auth.uid && request.resource.data.ownerId == request.auth.uid && request.resource.data.sourceType != 'official_school_exam')
          || isAdmin());
      allow delete: if signedIn() && ((resource.data.sourceType != 'official_school_exam' && resource.data.ownerId == request.auth.uid) || isAdmin());
      match /chunks/{chunkId} {
        allow read: if get(${DB}/user_exams/$(examId)).data.visibility == 'public' || get(${DB}/user_exams/$(examId)).data.sourceType == 'official_school_exam' || (signedIn() && (get(${DB}/user_exams/$(examId)).data.ownerId == request.auth.uid || isAdmin()));
        allow create, update: if signedIn() && validMaterialChunk(request.resource.data)
          && ((request.resource.data.ownerId == request.auth.uid && (!exists(${DB}/user_exams/$(examId)) || get(${DB}/user_exams/$(examId)).data.ownerId == request.auth.uid))
            || isAdmin());
        allow delete: if signedIn() && (resource.data.ownerId == request.auth.uid || isAdmin());
      }
      match /solvers/{solverUid} {
        allow read: if examId == 'official_nguyendu_gk1_2026_2027'
          || (exists(${DB}/user_exams/$(examId))
            && (get(${DB}/user_exams/$(examId)).data.visibility == 'public'
              || get(${DB}/user_exams/$(examId)).data.sourceType == 'official_school_exam'))
          || (signedIn() && (solverUid == request.auth.uid
            || (exists(${DB}/user_exams/$(examId))
              && get(${DB}/user_exams/$(examId)).data.ownerId == request.auth.uid)
            || isAdmin()));
        allow create, update: if signedIn() && solverUid == request.auth.uid
          && (examId == 'official_nguyendu_gk1_2026_2027'
            || (exists(${DB}/user_exams/$(examId))
              && (get(${DB}/user_exams/$(examId)).data.visibility == 'public'
                || get(${DB}/user_exams/$(examId)).data.sourceType == 'official_school_exam'
                || get(${DB}/user_exams/$(examId)).data.ownerId == request.auth.uid)))
          && validExamSolver(request.resource.data, solverUid, examId);
        allow delete: if signedIn() && (solverUid == request.auth.uid || isAdmin());
      }
    }
    match /exam_attempts/{attemptId} {
      allow read: if signedIn() && (resource.data.uid == request.auth.uid || isAdmin());
      allow create: if signedIn() && validExamAttempt(request.resource.data, attemptId);
      allow update: if signedIn() && resource.data.uid == request.auth.uid && validExamAttempt(request.resource.data, attemptId);
      allow delete: if signedIn() && (resource.data.uid == request.auth.uid || isAdmin());
    }
`;
}
if (require.main === module) { fs.writeFileSync(path.join(__dirname, '..', 'firestore.eco.rules'), build()); console.log('Đã sinh firestore.eco.rules'); }
module.exports = { build };
