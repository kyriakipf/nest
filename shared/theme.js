/* Nest light / dark mode. The choice ('auto', 'light' or 'dark') is saved on the phone
   and shared by the hub and every app inside it. 'auto' follows the phone's setting. */
(function () {
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function pref() { try { return localStorage.getItem('nestTheme') || 'auto'; } catch (e) { return 'auto'; } }
  function apply() {
    var p = pref(), dark = p === 'dark' || (p === 'auto' && mq && mq.matches);
    var root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.style.colorScheme = dark ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#181614' : '#F4F3F0');
  }
  window.NEST_THEME = {
    get: pref,
    set: function (p) { try { localStorage.setItem('nestTheme', p); } catch (e) {} apply(); },
    apply: apply
  };
  apply();
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply); }
  window.addEventListener('storage', function (e) { if (e.key === 'nestTheme') apply(); });
  document.addEventListener('DOMContentLoaded', apply);
})();
