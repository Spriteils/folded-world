// storage.js - сохранение прогресса и настроек (localStorage с фолбэком в память). Без DOM.
// FW.Storage - экземпляр по умолчанию; FW.Storage.create(backend, opts) - отдельный экземпляр (для тестов).
(function (FW) {
  'use strict';
  var KEY = 'foldedworld.save';
  var LEGACY_KEY = 'foldedworld.stars.v1';
  var VERSION = 1;

  function defaultSettings() { return { music: 0.7, sfx: 0.8, vibration: true, language: null, tutorialSeen: {} }; }
  var TUT_KEYS = ['t1', 't2', 't8', 't10', 't21', 't31'];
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

  function create(backend, opts) {
    opts = opts || {};
    var key = opts.key || KEY;
    var legacyKey = opts.legacyKey || null;
    var data = { v: VERSION, stars: {}, settings: defaultSettings() };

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
      return { v: VERSION, stars: stars, settings: cleanSettings(obj.settings) };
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

    function save() {
      try { backend.setItem(key, JSON.stringify(data)); return true; } catch (e) { return false; }
    }

    function load() {
      data = { v: VERSION, stars: {}, settings: defaultSettings() };
      var raw = null;
      try { raw = backend.getItem(key); } catch (e) { raw = null; }
      if (raw) {
        try { data = parseSave(raw); }
        catch (e) { data = { v: VERSION, stars: {}, settings: defaultSettings() }; save(); }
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

    function isUnlocked(id) { return id <= 1 || getStars(id - 1) > 0; }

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

    function reset() {
      data = { v: VERSION, stars: {}, settings: data.settings };
      save();
    }

    load();
    return {
      load: load, save: save, getStars: getStars, setBest: setBest, isUnlocked: isUnlocked,
      getSettings: getSettings, setSettings: setSettings, reset: reset, refresh: refresh
    };
  }

  var inst = create(defaultBackend(), { legacyKey: LEGACY_KEY });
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
