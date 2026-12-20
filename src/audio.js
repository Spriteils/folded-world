// Звук (T8): всё синтезируется Web Audio, без файлов. FW.Audio = create(реальное окружение); FW.Audio.create(env) - фабрика для тестов.
// Без таймеров: звуки планируются по currentTime, музыка - один раз отрендеренный OfflineAudioContext буфер с loop=true,
// смена мира - гейн-рампы. Если Web Audio нет или что-то бросает исключение - все методы тихо ничего не делают.
(function (FW) {
  'use strict';

  var DEFAULT_MUSIC = { root: 60, scale: [0, 2, 4, 7, 9], bpm: 76, timbre: 'triangle', prog: [0, 3, 4, 2] };

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function create(env) {
    var Ctor = env && env.AudioContext, OfflineCtor = env && env.OfflineAudioContext;
    var doc = env && env.document, getSettings = (env && env.getSettings) || function () { return { music: 0.7, sfx: 0.8 }; };
    var getTheme = (env && env.getTheme) || function () { return null; };
    var ctx = null, sfxBus = null, musicBus = null, noiseBuf = null, failed = false;
    var wantWorld = -1, curWorld = -1, curSrc = null, curEnv = null;
    var cache = {}, pending = {}, nodesCreated = 0;

    function safe(fn) { try { return fn(); } catch (e) { return undefined; } }
    function sets() {
      var s = safe(getSettings) || {};
      return { music: typeof s.music === 'number' ? s.music : 0.7, sfx: typeof s.sfx === 'number' ? s.sfx : 0.8 };
    }

    // ---------- контекст ----------
    function ensureCtx() {
      if (ctx || failed || !Ctor) return ctx;
      try {
        ctx = new Ctor();
        sfxBus = ctx.createGain(); sfxBus.connect(ctx.destination);
        musicBus = ctx.createGain(); musicBus.connect(ctx.destination);
        nodesCreated += 2;
        applyVolumes();
      } catch (e) { failed = true; ctx = null; }
      return ctx;
    }

    function applyVolumes() {
      if (!ctx) return;
      var s = sets();
      safe(function () { sfxBus.gain.value = s.sfx; musicBus.gain.value = s.music * 0.45; });
    }

    // вызывается по первому жесту пользователя (политика автозапуска)
    function unlock() {
      if (!ensureCtx()) return false;
      safe(function () { if (ctx.state === 'suspended' && !held()) { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } });
      if (held()) applyHold();
      syncMusic();
      return true;
    }

    // ---------- примитивы ----------
    function getNoise() {
      if (noiseBuf) return noiseBuf;
      var n = Math.floor(ctx.sampleRate * 0.6), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), seed = 1;
      for (var i = 0; i < n; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; d[i] = seed / 2147483648 - 1; }
      noiseBuf = b; return b;
    }

    function env_(g, t, a, peak, dur) { // огибающая: атака a, затем экспоненциальный спад к t+dur
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }

    function tone(type, f0, f1, t, dur, peak, attack, dest) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env_(g, t, attack || 0.005, peak, dur);
      o.connect(g); g.connect(dest || sfxBus);
      o.start(t); o.stop(t + dur + 0.05);
      nodesCreated += 2;
    }

    function noise(t, dur, peak, ftype, f0, f1, q) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = getNoise(); s.loop = true;
      f.type = ftype; f.Q.value = q || 1;
      f.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      env_(g, t, Math.min(0.04, dur * 0.3), peak, dur);
      s.connect(f); f.connect(g); g.connect(sfxBus);
      s.start(t); s.stop(t + dur + 0.05);
      nodesCreated += 3;
    }

    function sfx(fn) {
      if (!ctx || sets().sfx <= 0.001) return;
      safe(function () { fn(ctx.currentTime + 0.005); });
    }

    // ---------- эффекты ----------
    function fold() { sfx(function (t) { noise(t, 0.26, 0.55, 'bandpass', 700, 2800, 1.3); noise(t + 0.02, 0.16, 0.25, 'highpass', 3000, 4500, 0.7); tone('sine', 120, 70, t, 0.12, 0.12); }); }
    function click() { sfx(function (t) { tone('triangle', 720, 520, t, 0.06, 0.3); noise(t, 0.03, 0.12, 'highpass', 4000, 4000, 0.7); }); }
    function step() { sfx(function (t) { noise(t, 0.07, 0.2, 'lowpass', 600, 300, 0.8); tone('sine', 150, 90, t, 0.08, 0.14); }); }
    function invalid() { sfx(function (t) { tone('sine', 170, 70, t, 0.2, 0.4); noise(t, 0.08, 0.12, 'lowpass', 400, 200, 0.8); }); }
    // портал: шорох воздуха и два звонких тона вверх (вход и выход), ~0.3 с
    function portal() { sfx(function (t) { noise(t, 0.3, 0.18, 'bandpass', 500, 2400, 2.2); tone('sine', 420, 880, t, 0.18, 0.22, 0.01); tone('sine', 880, 1320, t + 0.15, 0.2, 0.2, 0.01); }); }
    function win() {
      sfx(function (t) {
        var notes = [72, 76, 79, 84];
        for (var i = 0; i < notes.length; i++) {
          tone('triangle', mtof(notes[i]), 0, t + i * 0.11, 0.55, 0.28);
          tone('sine', mtof(notes[i] + 12), 0, t + i * 0.11, 0.4, 0.08);
        }
      });
    }
    // звон звезды i (0..2), delay - через сколько секунд
    function star(i, delay) {
      sfx(function (t) {
        var f = 880 * [1, 1.25, 1.5][Math.max(0, Math.min(2, i | 0))], tt = t + (delay || 0);
        tone('sine', f, 0, tt, 0.7, 0.3, 0.004);
        tone('sine', f * 2.01, 0, tt, 0.45, 0.1, 0.004);
        tone('triangle', f * 3, 0, tt, 0.2, 0.04, 0.004);
      });
    }

    // ---------- музыка ----------
    function musicParams(world) {
      var th = safe(function () { return getTheme(world); });
      var m = th && th.music;
      if (!m) return DEFAULT_MUSIC;
      return m;
    }

    // чистая функция: список нот для петли { t, dur, midi, kind } и длительность петли (сек)
    function composeMusic(p, world) {
      var beat = 60 / p.bpm, bars = 8, dur = bars * 4 * beat, ev = [], seed = 977 + world * 131, i, b;
      function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
      function deg(d, oct) { var n = p.scale.length, o = Math.floor(d / n); return p.root + p.scale[((d % n) + n) % n] + 12 * (o + (oct || 0)); }
      for (b = 0; b < bars; b++) {
        var r = p.prog[b % p.prog.length], t0 = b * 4 * beat;
        ev.push({ t: t0, dur: 4 * beat * 0.98, midi: deg(r, -1), kind: 'bass' });
        var chord = [deg(r, 0), deg(r + 2, 0), deg(r + 4, 0)];
        for (i = 0; i < 3; i++) ev.push({ t: t0, dur: 4 * beat * 0.98, midi: chord[i], kind: 'pad' });
        var step = 0;
        while (step < 8) { // восьмые: редкая мелодия
          if (rnd() < 0.5) {
            var d = r + Math.floor(rnd() * 6) - 1, len = 1 + Math.floor(rnd() * 2);
            ev.push({ t: t0 + step * beat / 2, dur: len * beat * 1.4, midi: deg(d, 1), kind: 'lead' });
            step += len;
          } else step++;
        }
      }
      return { events: ev, dur: dur };
    }

    function renderMusic(world) {
      if (cache[world]) return Promise.resolve(cache[world]);
      if (pending[world]) return pending[world];
      var Off = OfflineCtor;
      if (!Off) return Promise.resolve(null);
      var pr = new Promise(function (resolve) {
        try {
          var p = musicParams(world), comp = composeMusic(p, world), sr = 22050;
          var oc = new Off(1, Math.floor(comp.dur * sr), sr);
          var master = oc.createGain(); master.gain.value = 0.5; master.connect(oc.destination);
          var lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = p.cutoff || 2400; lp.connect(master);
          comp.events.forEach(function (e) {
            var o = oc.createOscillator(), g = oc.createGain(), pk, at, tp = p.timbre;
            if (e.kind === 'bass') { tp = 'sine'; pk = 0.35; at = 0.25; }
            else if (e.kind === 'pad') { pk = 0.11; at = 0.9; }
            else { pk = 0.2; at = 0.02; }
            o.type = tp; o.frequency.value = mtof(e.midi);
            if (e.kind === 'pad') o.detune.value = (e.midi % 3 - 1) * 6;
            var end = Math.min(e.t + e.dur, comp.dur - 0.01);
            g.gain.setValueAtTime(0.0001, e.t);
            g.gain.linearRampToValueAtTime(pk, e.t + at);
            if (e.kind === 'lead') g.gain.exponentialRampToValueAtTime(0.0001, end);
            else { g.gain.setValueAtTime(pk, Math.max(e.t + at, end - 0.6)); g.gain.linearRampToValueAtTime(0.0001, end); }
            o.connect(g); g.connect(lp);
            o.start(e.t); o.stop(end + 0.02);
          });
          var done = function (buf) { cache[world] = buf; delete pending[world]; resolve(buf); };
          var rp = oc.startRendering();
          if (rp && rp.then) rp.then(done, function () { delete pending[world]; resolve(null); });
          else oc.oncomplete = function (ev) { done(ev.renderedBuffer); };
        } catch (e) { delete pending[world]; resolve(null); }
      });
      pending[world] = pr;
      return pr;
    }

    function stopCurrent(fade) {
      if (!curSrc) return;
      var src = curSrc, g = curEnv;
      curSrc = null; curEnv = null;
      safe(function () {
        var t = ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + fade);
        src.stop(t + fade + 0.05);
      });
    }

    function startWorld(world, buf) {
      var src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
      src.buffer = buf; src.loop = true;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1);
      src.connect(g); g.connect(musicBus);
      src.start(t);
      nodesCreated += 2;
      stopCurrent(1);
      curSrc = src; curEnv = g; curWorld = world;
    }

    // приводит музыку к желаемому состоянию (мир + громкость), без таймеров
    function syncMusic() {
      if (!ctx) return;
      safe(function () {
        applyVolumes();
        if (sets().music <= 0.001 || wantWorld < 0) { stopCurrent(0.3); curWorld = -1; return; }
        if (curWorld === wantWorld && curSrc) return;
        var w = wantWorld;
        renderMusic(w).then(function (buf) {
          if (!buf || !ctx || w !== wantWorld || sets().music <= 0.001) return;
          if (curWorld === w && curSrc) return;
          safe(function () { startWorld(w, buf); });
        });
      });
    }

    function setWorld(w) { wantWorld = w | 0; syncMusic(); }
    function refresh() { syncMusic(); }

    // ---------- жизненный цикл ----------
    // молчим, пока вкладка скрыта, окно без фокуса (blur) или идёт реклама/пауза платформы: причины складываются
    var holds = {};
    function held() {
      if (doc && doc.hidden) return true;
      for (var k in holds) if (holds[k]) return true;
      return false;
    }
    function applyHold() {
      if (!ctx) return;
      safe(function () {
        var h = held(), p = h ? ctx.suspend() : ctx.resume();
        if (p && p.catch) p.catch(function () {});
      });
    }
    function hold(reason, on) { holds[reason] = !!on; applyHold(); }
    function onVisibility() { applyHold(); }

    function init() {
      if (!doc || !doc.addEventListener) return;
      var first = function () {
        if (unlock()) { doc.removeEventListener('pointerdown', first, true); doc.removeEventListener('keydown', first, true); }
      };
      doc.addEventListener('pointerdown', first, true);
      doc.addEventListener('keydown', first, true);
      doc.addEventListener('visibilitychange', onVisibility);
      doc.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== doc) { if (t.tagName === 'BUTTON') { if (!t.disabled) click(); return; } t = t.parentNode; }
      }, true);
    }

    return {
      create: create, init: init, hold: hold, isHeld: held, unlock: unlock, refresh: refresh, setWorld: setWorld,
      fold: fold, click: click, step: step, invalid: invalid, portal: portal, win: win, star: star,
      composeMusic: composeMusic,
      stats: function () { return { state: ctx ? ctx.state : 'none', world: curWorld, want: wantWorld, nodes: nodesCreated, cached: Object.keys(cache).length, failed: failed }; }
    };
  }

  var real = create({
    AudioContext: window.AudioContext || window.webkitAudioContext,
    OfflineAudioContext: window.OfflineAudioContext || window.webkitOfflineAudioContext,
    document: window.document,
    getSettings: function () { return FW.Storage && FW.Storage.getSettings(); },
    getTheme: function (w) { return FW.Themes && FW.Themes.get(w); }
  });
  FW.Audio = real;
})(window.FW = window.FW || {});
