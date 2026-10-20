(function () {
  'use strict';
  App.initTheme();
  window.addEventListener('hashchange', App.render);
  Promise.all([
    App.get('/api/me').then(function (r) { App.state.user = r.user; }).catch(function () {}),
    App.get('/api/status').then(function (s) { App.state.status = s; }).catch(function () {}),
  ]).then(function () { App.render(); });
})();
