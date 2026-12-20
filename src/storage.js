// storage.js - сохранение прогресса и настроек (localStorage с фолбэком в память). Без DOM.
// FW.Storage - экземпляр по умолчанию; FW.Storage.create(backend, opts) - отдельный экземпляр (для тестов).
(function (FW) {
  'use strict';
  // для тестов во фрейме: ?savekey=имя даёт отдельную запись, чужие вкладки её не трогают
  var KEY = (function () { try { var m = /[?&]savekey=([A-Za-z0-9._-]{1,40})/.exec(window.location.search) || (typeof window.FW_SAVEKEY === 'string' ? [null, window.FW_SAVEKEY] : null); return m && /^[A-Za-z0-9._-]{1,40}$/.test(m[1]) ? 'foldedworld.test.' + m[1] : 'foldedworld.save'; } catch (e) { return 'foldedworld.save'; } })();
  var LEGACY_KEY = 'foldedworld.stars.v1';
  var VERSION = 1;

  function defaultSettings() { return { music: 0.7, sfx: 0.8, vibration: true, language: null, tutorialSeen: {} }; }
  var TUT_KEYS = ['passBy', 't1', 't2', 't8', 't10', 't21', 't31', 't41', 't51'];
  var OUTFIT_IDS = ['scarf', 'cap', 'bow', 'flowers', 'glasses', 'headphones', 'beanie', 'pirate', 'crown', 'cape', 'wizard', 'astronaut', 'santa', 'star'];
  var MAX_CUSTOM = 20;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function cleanInt(v, max) { v = Math.floor(Number(v)); return isFinite(v) ? Math.max(0, Math.min(max, v)) : 0; }
  function cleanDay(v) { return (typeof v === 'string' && DATE_RE.test(v)) ? v : null; }
  var RIB_RE = /^[ku]{0,60}$/;
  // попытка загадки дня: { day, rib: 'kuk...', hints } - лента сгибов (k - остался, u - отменён) за всё время до первой победы
  function cleanRun(v) {
    if (!v || typeof v !== 'object' || !cleanDay(v.day) || typeof v.rib !== 'string' || !RIB_RE.test(v.rib)) return null;
    return { day: v.day, rib: v.rib, hints: cleanInt(v.hints, 99) };
  }
  // замороженный первый результат дня
  function cleanRes(v) {
    var r = cleanRun(v);
    if (!r || !v.folds) return null;
    r.folds = cleanInt(v.folds, 99); r.target = cleanInt(v.target, 99);
    return r.folds > 0 ? r : null;
  }
  function cleanSkipped(v) {
    var r = {};
    if (v && typeof v === 'object') for (var id in v) if (Object.prototype.hasOwnProperty.call(v, id) && /^\d+$/.test(id) && v[id] === true) r[id] = true;
    return r;
  }
  function defaultDaily() { return { lastDay: null, streak: 0, bestStreak: 0, bestDay: null, bestFolds: 0 }; }
  function cleanDaily(d) {
    var r = defaultDaily();
    if (!d || typeof d !== 'object') return r;
    r.lastDay = cleanDay(d.lastDay); r.bestDay = cleanDay(d.bestDay);
    r.streak = cleanInt(d.streak, 9999); r.bestStreak = Math.max(cleanInt(d.bestStreak, 9999), r.streak); r.bestFolds = cleanInt(d.bestFolds, 99);
    if (!r.lastDay) { r.streak = 0; }
    var run = cleanRun(d.run), res = cleanRes(d.res);
    if (run) r.run = run;
    if (cleanInt(d.legend, 99) > 0) r.legend = cleanInt(d.legend, 99);
    if (res) r.res = res;
    return r;
  }
  // наряд за рекламу: { id, day } - действует до конца дня day
  function cleanAdOutfit(v) { return v && typeof v === 'object' && OUTFIT_IDS.indexOf(v.id) >= 0 && cleanDay(v.day) ? { id: v.id, day: v.day } : null; }
  function cleanOutfit(v) { return OUTFIT_IDS.indexOf(v) >= 0 ? v : null; }
  function cleanCustom(v) {
    var r = [], seen = {};
    if (!Array.isArray(v)) return r;
    for (var i = 0; i < v.length && r.length < MAX_CUSTOM; i++) {
      var c = v[i];
      if (!c || typeof c.code !== 'string' || !/^[A-Za-z0-9_-]{4,64}$/.test(c.code) || seen[c.code]) continue;
      seen[c.code] = true;
      r.push({ code: c.code, folds: Math.max(1, cleanInt(c.folds, 99)) });
    }
    return r;
  }
  // черновик редактора: проверяется при чтении; null, если что-то не так
  var DRAFT_SYMS = '.#~SGO\u2500\u2502\u250c\u2510\u2514\u2518\u251c\u2524\u252c\u2534\u253c=\u2016KDsg';
  function cleanDraft(d) {
    try {
      if (!d || typeof d !== 'object' || !Array.isArray(d.map) || d.map.length < 3 || d.map.length > 6) return null;
      var h = d.map.length, w = (typeof d.map[0] === 'string') ? d.map[0].length : 0, y, x;
      if (w < 3 || w > 6) return null;
      for (y = 0; y < h; y++) {
        if (typeof d.map[y] !== 'string' || d.map[y].length !== w) return null;
        for (x = 0; x < w; x++) if (DRAFT_SYMS.indexOf(d.map[y].charAt(x)) < 0) return null;
      }
      var world = Math.floor(Number(d.world));
      if (!isFinite(world) || world < 0 || world > 7) return null;
      var pins = [], lines = [], i, seen = {};
      if (!Array.isArray(d.pins) || !Array.isArray(d.lines) || d.pins.length > 36 || d.lines.length > 10) return null;
      for (i = 0; i < d.pins.length; i++) {
        var p = d.pins[i];
        if (!p || !(p.x >= 0 && p.x < w && p.y >= 0 && p.y < h) || p.x !== Math.floor(p.x) || p.y !== Math.floor(p.y)) return null;
        if (!seen[p.x + ',' + p.y]) { seen[p.x + ',' + p.y] = true; pins.push({ x: p.x, y: p.y }); }
      }
      var ls = {};
      for (i = 0; i < d.lines.length; i++) {
        var l = d.lines[i];
        if (!l || (l.axis !== 'V' && l.axis !== 'H') || l.at !== Math.floor(l.at) || l.at < 1 || l.at > (l.axis === 'V' ? w : h) - 1) return null;
        if (!ls[l.axis + l.at]) { ls[l.axis + l.at] = true; lines.push({ axis: l.axis, at: l.at }); }
      }
      return { w: w, h: h, world: world, map: d.map.slice(), pins: pins, lines: lines };
    } catch (e) { return null; }
  }
  function cleanTut(v) {
    var r = {};
    if (v && typeof v === 'object') for (var i = 0; i < TUT_KEYS.length; i++) if (v[TUT_KEYS[i]] === true) r[TUT_KEYS[i]] = true;
    return r;
  }

  function clamp01(v, def) {
    v = Number(v);
    if (!isFinite(v)) return def;
    return Math.max(0, Math.min(1, v));
  }
  function cleanStars(v) {
    v = Math.floor(Number(v));
    return isFinite(v) ? Math.max(0, Math.min(3, v)) : 0;
  }
  function cleanSettings(s) {
    var d = defaultSettings();
    if (!s || typeof s !== 'object') return d;
    return {
      music: clamp01(s.music, d.music),
      sfx: clamp01(s.sfx, d.sfx),
      vibration: typeof s.vibration === 'boolean' ? s.vibration : d.vibration,
      language: (s.language === 'ru' || s.language === 'en') ? s.language : d.language,
      tutorialSeen: cleanTut(s.tutorialSeen)
    };
  }

  // Хранилище на localStorage; если он недоступен - объект в памяти.
  function defaultBackend() {
    try {
      var ls = window.localStorage, probe = '__fw_probe__';
      ls.setItem(probe, '1'); ls.removeItem(probe);
      return ls;
    } catch (e) {
      var mem = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; }
      };
    }
  }

  function blank() { return { v: VERSION, stars: {}, skipped: {}, settings: defaultSettings(), daily: defaultDaily(), outfit: null, custom: [], draft: null, adOutfit: null }; }

  function create(backend, opts) {
    opts = opts || {};
    var key = opts.key || KEY;
    var legacyKey = opts.legacyKey || null;
    var data = blank();

    function parseSave(raw) {
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || obj.v !== VERSION) throw new Error('bad save');
      var stars = {};
      if (obj.stars && typeof obj.stars === 'object') {
        for (var id in obj.stars) {
          if (Object.prototype.hasOwnProperty.call(obj.stars, id) && /^\d+$/.test(id)) {
            var s = cleanStars(obj.stars[id]);
            if (s > 0) stars[id] = s;
          }
        }
      }
      return { v: VERSION, stars: stars, skipped: cleanSkipped(obj.skipped), settings: cleanSettings(obj.settings), daily: cleanDaily(obj.daily), outfit: cleanOutfit(obj.outfit), custom: cleanCustom(obj.custom), draft: cleanDraft(obj.draft), adOutfit: cleanAdOutfit(obj.adOutfit) };
    }

    function migrateLegacy() {
      if (!legacyKey) return false;
      try {
        var raw = backend.getItem(legacyKey);
        if (!raw) return false;
        var old = JSON.parse(raw), n = 0;
        if (!old || typeof old !== 'object') return false;
        for (var id in old) {
          if (Object.prototype.hasOwnProperty.call(old, id) && /^\d+$/.test(id)) {
            var s = cleanStars(old[id]);
            if (s > 0) { data.stars[id] = s; n++; }
          }
        }
        return n > 0;
      } catch (e) { return false; }
    }

    function save(immediate) {
      var json;
      try { json = JSON.stringify(data); backend.setItem(key, json); } catch (e) { return false; }
      if (opts.cloud) { try { var P = FW.Platform; if (P && typeof P.saved === 'function') P.saved(json, immediate === true); } catch (e2) { /* облако не мешает игре */ } }
      return true;
    }

    function load() {
      data = blank();
      var raw = null;
      try { raw = backend.getItem(key); } catch (e) { raw = null; }
      if (raw) {
        try { data = parseSave(raw); }
        catch (e) { data = blank(); save(); }
      } else if (migrateLegacy()) {
        save();
      }
      return data;
    }

    // перечитать данные из хранилища (изменения из другой вкладки); при ошибке чтения остаются данные в памяти
    function refresh() {
      try {
        var raw = backend.getItem(key);
        if (raw) data = parseSave(raw);
      } catch (e) { /* оставляем data */ }
    }

    function getStars(id) { return data.stars[id] || 0; }

    function setBest(id, stars) {
      stars = cleanStars(stars);
      refresh();
      var cur = getStars(id);
      if (stars > cur) { data.stars[id] = stars; save(); cur = stars; }
      return cur;
    }

    function isSkipped(id) { return !!(data.skipped && data.skipped[id]); }
    function setSkipped(id) { refresh(); if (!data.skipped) data.skipped = {}; if (getStars(id) === 0) { data.skipped[id] = true; save(); } return isSkipped(id); }
    function passed(id) { return getStars(id) > 0 || isSkipped(id); }
    function isUnlocked(id) { return id <= 1 || passed(id - 1) || passed(id - 2); } // можно пропустить один уровень; пропущенный открывает следующий

    function getSettings() { return cleanSettings(data.settings); }
    function setSettings(patch) {
      refresh();
      var merged = cleanSettings(data.settings);
      if (patch && typeof patch === 'object') {
        for (var k in patch) {
          if (!Object.prototype.hasOwnProperty.call(patch, k)) continue;
          if (k === "language" && patch[k] !== "ru" && patch[k] !== "en") continue; // неверный язык игнорируем
          merged[k] = patch[k];
        }
      }
      data.settings = cleanSettings(merged);
      save();
      return getSettings();
    }

    function totalStars() {
      var n = 0;
      for (var id in data.stars) if (Object.prototype.hasOwnProperty.call(data.stars, id)) n += data.stars[id];
      return n;
    }

    function getDaily() { return cleanDaily(data.daily); }
    function setDaily(d) { refresh(); data.daily = cleanDaily(d); save(); return getDaily(); }

    function getOutfit() { return cleanOutfit(data.outfit); }
    function setOutfit(id) { refresh(); data.outfit = cleanOutfit(id); save(); return getOutfit(); }

    // свои уровни (только код и число сгибов): не больше MAX_CUSTOM; reset() их не трогает
    function getCustom() { return cleanCustom(data.custom); }
    function addCustom(code, folds) {
      refresh();
      var list = cleanCustom(data.custom);
      for (var i = 0; i < list.length; i++) if (list[i].code === code) return 'dup';
      if (list.length >= MAX_CUSTOM) return 'full';
      var next = cleanCustom(list.concat([{ code: code, folds: folds }]));
      if (next.length !== list.length + 1) return 'bad';
      data.custom = next; save();
      return 'ok';
    }
    function removeCustom(code) {
      refresh();
      data.custom = cleanCustom(data.custom).filter(function (c) { return c.code !== code; });
      save();
    }

    function getAdOutfit() { return cleanAdOutfit(data.adOutfit); }
    function setAdOutfit(id, day) { refresh(); data.adOutfit = id ? cleanAdOutfit({ id: id, day: day }) : null; save(); return getAdOutfit(); }

    // Объединение сохранений (локальное + облако). Прогресс не уменьшается: максимум звёзд, объединение пропусков и своих уровней,
    // загадка дня с более поздним lastDay (лучшие серии - максимум). Мусор из облака отбрасывается чисткой и не мешает.
    // merge(local, remote): чистая функция, возвращает объединённое сохранение; merge(remote): влить remote в текущие данные и сохранить.
    function norm(x) {
      try { return parseSave(typeof x === 'string' ? x : JSON.stringify(x)); } catch (e) { return null; }
    }
    function mergeSaves(a, b) {
      a = norm(a); b = norm(b);
      if (!a && !b) return blank();
      if (!a) return b;
      if (!b) return a;
      var r = blank(), id, i;
      for (id in a.stars) r.stars[id] = a.stars[id];
      for (id in b.stars) r.stars[id] = Math.max(r.stars[id] || 0, b.stars[id]);
      for (id in a.skipped) if (!r.stars[id]) r.skipped[id] = true;
      for (id in b.skipped) if (!r.stars[id]) r.skipped[id] = true;
      r.settings = a.settings;
      var da = a.daily, db = b.daily, la = da.lastDay || '', lb = db.lastDay || '';
      var win = lb > la ? db : da, lose = win === da ? db : da; // строки YYYY-MM-DD сравниваются как даты
      r.daily = cleanDaily(win);
      r.daily.bestStreak = Math.max(da.bestStreak, db.bestStreak, r.daily.streak);
      if (!r.daily.res && lose.res && (!r.daily.lastDay || lose.res.day >= r.daily.lastDay)) r.daily.res = lose.res;
      if (!r.daily.run && lose.run) r.daily.run = lose.run;
      if (la === lb) { // один и тот же день: лучший результат дня - меньшее число сгибов
        var fa = da.bestFolds || 0, fb = db.bestFolds || 0;
        r.daily.bestFolds = fa && fb ? Math.min(fa, fb) : (fa || fb);
      }
      r.daily = cleanDaily(r.daily);
      r.outfit = a.outfit || b.outfit;
      var seen = {};
      r.custom = [];
      a.custom.concat(b.custom).forEach(function (c) { if (!seen[c.code] && r.custom.length < MAX_CUSTOM) { seen[c.code] = true; r.custom.push(c); } });
      var xa = a.adOutfit, xb = b.adOutfit;
      r.adOutfit = xa && xb ? (xb.day > xa.day ? xb : xa) : (xa || xb);
      r.draft = a.draft || b.draft;
      return r;
    }
    function merge(x, y) {
      if (arguments.length >= 2) return mergeSaves(x, y);
      refresh();
      var m = norm(x);
      if (!m) return false; // мусор: ничего не трогаем
      data = mergeSaves(data, m);
      save();
      return true;
    }

    function getDraft() { return cleanDraft(data.draft); }
    function setDraft(m) { refresh(); data.draft = m ? cleanDraft(m) : null; save(); }

    function reset() {
      data = { v: VERSION, stars: {}, skipped: {}, settings: data.settings, daily: defaultDaily(), outfit: null, custom: data.custom, draft: data.draft, adOutfit: null };
      save(true);
    }

    load();
    return {
      load: load, save: save, getStars: getStars, setBest: setBest, isUnlocked: isUnlocked, isSkipped: isSkipped, setSkipped: setSkipped,
      getSettings: getSettings, setSettings: setSettings, reset: reset, refresh: refresh,
      totalStars: totalStars, getDaily: getDaily, setDaily: setDaily, getOutfit: getOutfit, setOutfit: setOutfit,
      getAdOutfit: getAdOutfit, setAdOutfit: setAdOutfit, merge: merge, getDraft: getDraft, setDraft: setDraft, getCustom: getCustom, addCustom: addCustom, removeCustom: removeCustom, MAX_CUSTOM: MAX_CUSTOM
    };
  }

  var inst = create(defaultBackend(), { legacyKey: LEGACY_KEY, cloud: true });
  inst.create = create;
  inst.onExternalChange = null; // вызывается после обновления из другой вкладки
  try {
    window.addEventListener('storage', function (e) {
      if (e.key !== null && e.key !== KEY) return;
      inst.refresh();
      if (typeof inst.onExternalChange === 'function') inst.onExternalChange();
    });
  } catch (e) { /* нет window */ }
  FW.Storage = inst;
})(window.FW = window.FW || {});
