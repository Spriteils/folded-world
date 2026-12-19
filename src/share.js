// share.js - «Поделиться»: текст без подсказок решения, ссылки, отправка (share -> буфер -> поле). Без DOM.
// Игра может быть открыта в окне itch.io, поэтому ссылка ВСЕГДА ведёт на основной адрес, а не на location.
(function (FW) {
  'use strict';

  var BASE = 'https://spriteils.github.io/folded-world/';

  function starsText(n) {
    n = Math.max(0, Math.min(3, n | 0));
    var s = '';
    for (var i = 0; i < 3; i++) s += i < n ? '\u2605' : '\u2606';
    return s;
  }

  function linkBase() { return BASE; }
  function linkDaily() { return BASE + '#daily'; }
  function linkLevel(code) { return BASE + '#level=' + encodeURIComponent(code); }

  // info: { title, stars, folds, url }; в тексте нет ходов и линий - только название, звёзды, число сгибов и ссылка
  function buildText(info) {
    var t = FW.I18n.t;
    return t('share.head', { title: String(info.title || '') }) + '\n' +
      starsText(info.stars) + ' ' + t('share.folds', { n: info.folds | 0 }) + '\n' + (info.url || BASE);
  }

  // разбор хеша адреса: { type: 'daily' } | { type: 'level', code } | null
  function parseHash(hash) {
    if (typeof hash !== 'string') return null;
    var h = hash.charAt(0) === '#' ? hash.slice(1) : hash;
    if (h === 'daily') return { type: 'daily' };
    if (h.indexOf('level=') === 0) {
      var code = h.slice(6);
      try { code = decodeURIComponent(code); } catch (e) { return { type: 'level', code: '' }; }
      return { type: 'level', code: code };
    }
    return null;
  }

  // вызывает then(ok, fail) у настоящего или поддельного (тесты) обещания
  function chain(p, ok, fail) {
    if (p && typeof p.then === 'function') p.then(ok, fail); else ok();
  }

  // Отправка. cb(result): 'shared' | 'copied' | 'manual' | 'cancelled'. Отмена системного окна - не ошибка.
  // env - подменяемое окружение { share, clipboard } (для тестов); по умолчанию navigator.
  function send(text, cb, env) {
    var nav = env || (typeof navigator !== 'undefined' ? navigator : {});
    var done = false;
    function finish(r) { if (done) return; done = true; cb(r); }
    function clip() {
      try {
        if (nav.clipboard && typeof nav.clipboard.writeText === 'function') {
          chain(nav.clipboard.writeText(text), function () { finish('copied'); }, function () { finish('manual'); });
          return;
        }
      } catch (e) { /* дальше - поле */ }
      finish('manual');
    }
    try {
      if (typeof nav.share === 'function') {
        chain(nav.share({ text: text }), function () { finish('shared'); }, function (err) {
          if (err && err.name === 'AbortError') finish('cancelled'); else clip();
        });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') { finish('cancelled'); return; }
    }
    clip();
  }

  FW.Share = {
    BASE: BASE, starsText: starsText, linkBase: linkBase, linkDaily: linkDaily, linkLevel: linkLevel,
    buildText: buildText, parseHash: parseHash, send: send
  };
})(window.FW = window.FW || {});
