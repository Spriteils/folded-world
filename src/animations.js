// animations.js - твины и функции плавности. Только время, без отрисовки.
(function (FW) {
  'use strict';
  var tweens = [];
  var speed = 1; // множитель скорости (для ботов/скриншотов): FW.debug.setSpeed

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  // opts: { dur (мс), lock (блокирует ввод), update(p 0..1), done() }
  function tween(opts) {
    var tw = { start: null, dur: Math.max(1, opts.dur), lock: !!opts.lock,
      update: opts.update || function () {}, done: opts.done || function () {} };
    tweens.push(tw);
    if (FW.Animations.onStart) FW.Animations.onStart();
    return tw;
  }

  function update(now) {
    var snapshot = tweens.slice();
    for (var i = 0; i < snapshot.length; i++) {
      var tw = snapshot[i];
      if (tw.start === null) tw.start = now;
      var p = clamp((now - tw.start) * speed / tw.dur, 0, 1);
      tw.update(p);
      if (p >= 1) {
        var idx = tweens.indexOf(tw);
        if (idx >= 0) tweens.splice(idx, 1);
        tw.done();
      }
    }
  }

  function busy() {
    for (var i = 0; i < tweens.length; i++) if (tweens[i].lock) return true;
    return false;
  }

  function active() { return tweens.length > 0; }

  function cancelAll() { tweens.length = 0; }
  function setSpeed(s) { speed = s > 0 ? s : 1; }

  FW.Animations = {
    tween: tween, update: update, busy: busy, active: active, onStart: null, cancelAll: cancelAll, setSpeed: setSpeed,
    easeInOutCubic: easeInOutCubic, easeOutCubic: easeOutCubic, clamp: clamp
  };
})(window.FW = window.FW || {});
