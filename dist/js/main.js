(function () {
  'use strict';
  App.initTheme();
  window.addEventListener('hashchange', App.render);
  // Đăng nhập bắt buộc: chờ Firebase xác định trạng thái đăng nhập, rồi mới vẽ trang (js/mt-auth.js đặt cổng trong App.render).
  Promise.all([
    window.MTAuth ? MTAuth.start() : Promise.resolve(),
    App.get('/api/status').then(function (s) { App.state.status = s; }).catch(function () {}),
  ]).then(function () {
    App.render();
    if (window.MTMusic && window.MTMusic.init) MTMusic.init();
    if (window.MTUserPalette) {
      if (MTUserPalette.checkIncomingShareUrl) MTUserPalette.checkIncomingShareUrl();
      if (MTUserPalette.syncGlobalThemeStats) MTUserPalette.syncGlobalThemeStats();
    }
  });
  window.addEventListener('hashchange', function () {
    if (window.MTUserPalette && MTUserPalette.checkIncomingShareUrl) MTUserPalette.checkIncomingShareUrl();
  });
})();
