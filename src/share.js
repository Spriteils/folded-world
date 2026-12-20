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
  function linkDaily(date) { return BASE + (date ? '#daily=' + date : '#daily'); }
  function linkLevel(code) { return BASE + '#level=' + encodeURIComponent(code); }
  // ссылка для текста: площадка может дать свою (на Яндексе - ссылка на игру там; '' - ссылки нет); на обычном сайте link() даёт null - тогда web-ссылка
  function urlFor(kind, value) {
    var l = null;
    try { var P = FW.Platform; l = P && typeof P.link === 'function' ? P.link(kind, value) : null; } catch (e) { l = null; }
    if (l != null) return l;
    return kind === 'daily' ? linkDaily(value) : kind === 'level' ? linkLevel(value) : linkBase();
  }

  // info: { title, stars, folds, url }; в тексте нет ходов и линий - только название, звёзды, число сгибов и ссылка
  // последняя строка со ссылкой: url не задан - обычная; '' (площадка не умеет строить ссылку) - строки нет совсем
  function tail(url, dflt) { var u = url == null ? dflt : url; return u ? '\n' + u : ''; }
  function buildText(info) {
    var t = FW.I18n.t;
    return t('share.head', { title: String(info.title || '') }) + '\n' +
      starsText(info.stars) + ' ' + t('share.folds', { n: info.folds | 0 }) + tail(info.url, BASE);
  }

  // Текст загадки дня (без подсказок решения): №, лента, сгибы/цель, подсказки, серия, ссылка
  var EM = { fox: '\uD83E\uDD8A', kept: '\uD83D\uDFE9', undone: '\uD83D\uDFE8', star: '\u2B50', crown: '\uD83D\uDC51', fire: '\uD83D\uDD25' };
  // «4 сгиба, 1 отмена» / «4 сгиба, без отмен»; подсказки - только если были. Отмена = квадрат undone в ленте
  // идеально: сгибов не больше цели, без отмен и подсказок
  function isPerfect(info) {
    var rib = String(info.rib || '');
    return (info.folds | 0) <= (info.target | 0) && rib.indexOf('u') < 0 && !(info.hints | 0);
  }
  function statsLine(info) {
    var t = FW.I18n.t, rib = String(info.rib || ''), u = 0, i, hints = info.hints | 0;
    for (i = 0; i < rib.length; i++) if (rib.charAt(i) === 'u') u++;
    var s = t('share.foldsN', { n: info.folds | 0 }) + ', ' + (u ? t('share.undosN', { n: u }) : t('share.noUndos'));
    if (hints) s += ', ' + t('share.hints', { n: hints });
    return s;
  }
  function buildDaily(info) {
    var t = FW.I18n.t, rib = String(info.rib || ''), sq = '', i, lim = rib.length > 12 ? 11 : rib.length;
    for (i = 0; i < lim; i++) sq += rib.charAt(i) === 'u' ? EM.undone : EM.kept;
    if (rib.length > 12) sq += '+' + (rib.length - 11);
    var l3 = statsLine(info);
    if ((info.streak | 0) >= 2) l3 += ' \u00B7 ' + EM.fire + (info.streak | 0);
    return t('share.dailyHead', { n: info.n | 0 }) + '\n' + EM.fox + sq + (isPerfect(info) ? EM.crown : EM.star) + '\n' + l3 + '\n' + t('share.ask') + tail(info.url, linkDaily(info.date));
  }

  // разбор хеша адреса: { type: 'daily' } | { type: 'level', code } | null
  function parseHash(hash) {
    if (typeof hash !== 'string') return null;
    var h = hash.charAt(0) === '#' ? hash.slice(1) : hash;
    if (h === 'daily') return { type: 'daily' };
    if (h.indexOf('daily=') === 0) return { type: 'daily', date: h.slice(6) };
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
    buildText: buildText, urlFor: urlFor, buildDaily: buildDaily, statsLine: statsLine, isPerfect: isPerfect, parseHash: parseHash, send: send
  };
})(window.FW = window.FW || {});
