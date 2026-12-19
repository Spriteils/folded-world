// Регистрация service worker. Тихо ничего не делает, если нельзя (file://, нет поддержки, другой хост без SW).
(function (FW) {
  'use strict';
  try {
    var p = window.location.protocol;
    if ((p === 'http:' || p === 'https:') && 'serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        try {
          var r = navigator.serviceWorker.register('sw.js');
          if (r && r.catch) r.catch(function () { /* SW недоступен - игра работает как обычно */ });
        } catch (e) { /* ignore */ }
      });
    }
  } catch (e) { /* ignore */ }
})(window.FW = window.FW || {});
