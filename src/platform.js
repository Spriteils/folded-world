// platform.js - площадка: обычный сайт ('web', все методы пустышки) или Яндекс Игры ('yandex'). Без DOM.
// Выбор по window.FW_PLATFORM. Любая ошибка SDK не мешает игре: все вызовы в try/catch, любой callback вызывается ровно один раз.
// FW.Platform - экземпляр по умолчанию; FW.Platform.create(env) - отдельный экземпляр (для тестов: env.win, env.setTimeout, env.clearTimeout, env.now, env.storage).
(function (FW) {
  'use strict';
  var INIT_TIMEOUT = 5000;   // init: не позже 5 с
  var AD_TIMEOUT = 5000;     // реклама: ждём открытия не дольше 5 с
  var CLOUD_GAP = 5000;      // облако: не чаще раза в 5 с
  var CLOUD_MAX = 190000;    // лимит Яндекса 200 КБ на игрока
  var CLOUD_KEY = 'fw';
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var CODE_RE = /^[A-Za-z0-9_-]{4,64}$/;
  var RU_LANGS = { ru: 1, be: 1, kk: 1, uk: 1, uz: 1 };

  function create(env) {
    env = env || {};
    var win = env.win || window;
    var setT = env.setTimeout || function (f, ms) { return win.setTimeout(f, ms); };
    var clearT = env.clearTimeout || function (id) { win.clearTimeout(id); };
    var now = env.now || function () { return Date.now(); };
    function storage() { return env.storage || FW.Storage; }

    var isYandex = win.FW_PLATFORM === 'yandex';
    var ysdk = null;
    var inited = false, initCbs = null, initTimer = null, pollTimer = null;
    var wantReady = false, readyDone = false;
    var gp = false, gpSent = false;           // желаемое и отправленное состояние геймплея
    var pauseFns = [], resumeFns = [], paused = false;
    var player = null, cloudOk = false;       // cloudOk: облако прочитано, можно писать
    var pending = null, lastSent = -1e9, cloudTimer = null;

    function safe(fn) { try { return fn(); } catch (e) { return undefined; } }
    function once(fn) { var done = false; return function () { if (done) return; done = true; var a = arguments; safe(function () { fn.apply(null, a); }); }; }
    function after(p, ok, bad) {
      try {
        if (p && typeof p.then === 'function') p.then(ok, bad); else ok(p);
      } catch (e) { safe(function () { bad(e); }); }
    }

    // --- пауза/возобновление (реклама и события платформы) ---
    function firePause() {
      if (paused) return;
      paused = true;
      pauseFns.slice().forEach(function (f) { safe(f); });
    }
    function fireResume() {
      if (!paused) return;
      paused = false;
      resumeFns.slice().forEach(function (f) { safe(f); });
    }

    // --- геймплей и готовность ---
    function sendGameplay() {
      if (!ysdk || gp === gpSent) return;
      gpSent = gp;
      safe(function () {
        var api = ysdk.features && ysdk.features.GameplayAPI;
        if (!api) return;
        if (gp) { if (api.start) api.start(); } else if (api.stop) api.stop();
      });
    }
    function sendReady() {
      if (!ysdk || !wantReady || readyDone) return;
      readyDone = true;
      safe(function () {
        var api = ysdk.features && ysdk.features.LoadingAPI;
        if (api && api.ready) api.ready();
      });
    }

    // --- облако ---
    function mergeCloud(raw) {
      if (typeof raw !== 'string' || raw.length > CLOUD_MAX) return false;
      try { var o = JSON.parse(raw); if (!o || typeof o !== 'object' || Array.isArray(o)) return false; } catch (e) { return false; }
      var st = storage();
      if (!st || typeof st.merge !== 'function') return false;
      try { st.merge(raw); return true; } catch (e) { return false; }
    }
    function flushCloud() {
      cloudTimer = null;
      if (pending === null || !player || !cloudOk) return;
      var json = pending; pending = null; lastSent = now();
      if (json.length > CLOUD_MAX) return;
      safe(function () {
        var data = {}; data[CLOUD_KEY] = json;
        after(player.setData(data, false), function () {}, function () {});
      });
    }
    function scheduleCloud() {
      if (cloudTimer !== null || pending === null || !player || !cloudOk) return;
      var wait = lastSent + CLOUD_GAP - now();
      if (wait <= 0) flushCloud(); else cloudTimer = setT(flushCloud, wait);
    }

    // --- запуск ---
    function finishInit() {
      if (inited) return;
      inited = true;
      if (initTimer !== null) { clearT(initTimer); initTimer = null; }
      if (pollTimer !== null) { clearT(pollTimer); pollTimer = null; }
      var cbs = initCbs || []; initCbs = null;
      cbs.forEach(function (f) { safe(f); });
    }
    function onSdk(sdk) {
      ysdk = sdk;
      safe(function () {
        if (typeof sdk.on === 'function') {
          sdk.on('game_api_pause', function () { firePause(); });
          sdk.on('game_api_resume', function () { fireResume(); });
        }
      });
      sendReady(); sendGameplay();
      try {
        after(sdk.getPlayer({ scopes: false }), function (p) {
          if (!p) { finishInit(); return; }
          player = p;
          after(p.getData([CLOUD_KEY]), function (d) {
            cloudOk = true;
            var merged = d && typeof d === 'object' && mergeCloud(d[CLOUD_KEY]);
            if (merged && inited && typeof api.onCloudMerged === 'function') safe(api.onCloudMerged);
            scheduleCloud();
            finishInit();
          }, function () { finishInit(); });
        }, function () { finishInit(); });
      } catch (e) { finishInit(); }
    }

    var api = {
      name: isYandex ? 'yandex' : 'web',
      onCloudMerged: null,   // вызывается, если облако пришло после старта игры и данные объединены

      init: function (cb) {
        cb = typeof cb === 'function' ? cb : function () {};
        if (!isYandex) { safe(cb); return; }
        if (inited) { safe(cb); return; }
        if (initCbs) { initCbs.push(cb); return; }
        initCbs = [cb];
        initTimer = setT(finishInit, INIT_TIMEOUT);
        // SDK подключён с async: ждём появления YaGames опросом раз в 100 мс, но не дольше общих 5 с
        function tryInit() {
          pollTimer = null;
          if (inited) return;
          try {
            if (!win.YaGames || typeof win.YaGames.init !== 'function') { pollTimer = setT(tryInit, 100); return; }
          after(win.YaGames.init(), function (sdk) {
            if (!sdk) { finishInit(); return; }
            onSdk(sdk);
          }, function () { finishInit(); });
          } catch (e) { finishInit(); }
        }
        tryInit();
      },

      lang: function () {
        if (!isYandex || !ysdk) return null;
        var l = safe(function () { return ysdk.environment.i18n.lang; });
        if (typeof l !== 'string' || !l) return null;
        return RU_LANGS[l.toLowerCase().slice(0, 2)] ? 'ru' : 'en';
      },

      startPayload: function () {
        if (!isYandex || !ysdk) return '';
        var p = safe(function () { return ysdk.environment.payload; });
        if (typeof p !== 'string') return '';
        var m;
        if (p === 'daily') return '#daily';
        if ((m = /^daily_(\d{4}-\d{2}-\d{2})$/.exec(p)) && DATE_RE.test(m[1])) return '#daily=' + m[1];
        if ((m = /^level_([A-Za-z0-9_-]{4,64})$/.exec(p))) return '#level=' + m[1];
        return '';
      },

      link: function (kind, value) {
        if (!isYandex) return null;
        var id = ysdk ? safe(function () { return ysdk.environment.app.id; }) : null;
        if (typeof id !== 'string' && typeof id !== 'number') return '';
        id = String(id);
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return '';
        var base = 'https://yandex.ru/games/app/' + id;
        if (kind === 'daily') {
          if (value && DATE_RE.test(String(value))) return base + '?payload=daily_' + value;
          return base + '?payload=daily';
        }
        if (kind === 'level') {
          if (typeof value === 'string' && CODE_RE.test(value)) return base + '?payload=level_' + value;
          return '';
        }
        return base;
      },

      ready: function () { if (!isYandex) return; wantReady = true; sendReady(); },

      gameplay: function (on) {
        if (!isYandex) return;
        gp = !!on; sendGameplay();
      },

      hasRewarded: function () {
        if (!isYandex || !ysdk) return false;
        return !!safe(function () { return ysdk.adv && typeof ysdk.adv.showRewardedVideo === 'function'; });
      },

      rewarded: function (cb) {
        cb = typeof cb === 'function' ? cb : function () {};
        var finish = once(cb);
        if (!api.hasRewarded()) { finish(false, 'error'); return; }
        var opened = false, rewarded = false, timer = null;
        function stopTimer() { if (timer !== null) { clearT(timer); timer = null; } }
        timer = setT(function () { timer = null; if (!opened) finish(false, 'error'); }, AD_TIMEOUT);
        try {
          ysdk.adv.showRewardedVideo({ callbacks: {
            onOpen: function () { opened = true; stopTimer(); firePause(); },
            onRewarded: function () { rewarded = true; },
            onClose: function () { opened = true; stopTimer(); fireResume(); finish(rewarded, rewarded ? undefined : 'closed'); },
            onError: function () { stopTimer(); if (opened) fireResume(); finish(false, 'error'); }
          } });
        } catch (e) { stopTimer(); finish(false, 'error'); }
      },

      interstitial: function (cb) {
        cb = typeof cb === 'function' ? cb : function () {};
        var finish = once(cb);
        if (!isYandex || !ysdk || !safe(function () { return ysdk.adv && typeof ysdk.adv.showFullscreenAdv === 'function'; })) { finish(); return; }
        var opened = false, timer = null;
        function stopTimer() { if (timer !== null) { clearT(timer); timer = null; } }
        timer = setT(function () { timer = null; if (!opened) finish(); }, AD_TIMEOUT);
        try {
          ysdk.adv.showFullscreenAdv({ callbacks: {
            onOpen: function () { opened = true; stopTimer(); firePause(); },
            onClose: function () { stopTimer(); if (opened) fireResume(); finish(); },
            onError: function () { stopTimer(); if (opened) fireResume(); finish(); }
          } });
        } catch (e) { stopTimer(); finish(); }
      },

      onPause: function (fn) { if (typeof fn === 'function') pauseFns.push(fn); },
      onResume: function (fn) { if (typeof fn === 'function') resumeFns.push(fn); },

      saved: function (json, immediate) {
        if (!isYandex || typeof json !== 'string') return;
        pending = json;
        if (immediate === true) { if (cloudTimer !== null) { clearT(cloudTimer); cloudTimer = null; } flushCloud(); return; } // сброс прогресса: ждать 5 с нельзя, закроют игру - вернётся старое облако
        scheduleCloud();
      }
    };
    return api;
  }

  var inst = create({});
  inst.create = create;
  FW.Platform = inst;
})(window.FW = window.FW || {});
