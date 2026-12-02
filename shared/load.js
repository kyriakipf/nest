/* Loads an app's files with the current version in their address, so phones never use an old copy. */
(function () {
  const v = new URLSearchParams(location.search).get('v') || (function () { try { return localStorage.getItem('appVersion'); } catch (e) { return null; } })() || String(Date.now());
  window.NEST_LOAD = function (css, js) {
    css.forEach(f => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f + '?v=' + v; document.head.appendChild(l); });
    js.forEach(f => { const s = document.createElement('script'); s.src = f + '?v=' + v; s.async = false; document.body.appendChild(s); });
  };
})();
