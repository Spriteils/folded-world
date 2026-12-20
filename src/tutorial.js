// Обучение (T11): уровень 1 - рука показывает "нажми на линию" -> "смахни"; шаги идут по реальным действиям игрока.
// Уровни 2, 8, 10 - короткие карточки (Отмена/Заново, вода, мост). Каждая часть показывается один раз (флаги в Storage).
// Анимация руки - CSS, только пока шаг активен; без таймеров. Логика игры не затрагивается.
(function (FW) {
  'use strict';

  var KEYS = { 1: 't1', 2: 't2', 8: 't8', 10: 't10', 21: 't21', 31: 't31', 41: 't41', 51: 't51' };
  var CARD_TEXT = { t2: 'tut.undo', t8: 'tut.water', t10: 'tut.bridge', t21: 'tut.pin', t31: 'tut.portal', t41: 'tut.key', t51: 'tut.two' };
  var def = null, api = null, mode = null, step = null, key = null;
  // карточки привязаны к подсказке уровня (tip), а не к его номеру: механики можно ставить на любые уровни; рука - на уровне 1, Отмена - на уровне 2
  var TIP_KEYS = { 'tip.water': 't8', 'tip.bridge': 't10', 'tip.pin': 't21', 'tip.portal': 't31', 'tip.key': 't41', 'tip.two': 't51' };
  function keyFor(lv) { if (lv.id === 1) return 't1'; if (lv.id === 2) return 't2'; return TIP_KEYS[lv.tip] || null; }

  function $(id) { return document.getElementById(id); }
  function seen(k) { try { return !!FW.Storage.getSettings().tutorialSeen[k]; } catch (e) { return false; } }
  function mark(k) {
    try { var s = FW.Storage.getSettings().tutorialSeen; s[k] = true; FW.Storage.setSettings({ tutorialSeen: s }); } catch (e) { /* ignore */ }
  }
  function sameLine(a, b) { return !!a && !!b && a.axis === b.axis && a.at === b.at; }

  function hide() {
    var layer = $('tutLayer');
    if (layer) layer.className = 'hidden';
    var hand = $('tutHand');
    if (hand) hand.setAttribute('class', 'hidden');
    var u = $('btnUndo'), r = $('btnRestart');
    if (u) u.classList.remove('tut-glow');
    if (r) r.classList.remove('tut-glow');
  }

  function stop() { mode = null; step = null; key = null; hide(); }

  function finish() { if (key) mark(key); var wasActive = mode !== null; stop(); if (wasActive && api && api.refresh) api.refresh(); }

  // положение и текст текущего шага
  function render() {
    if (!mode || !$('tutLayer')) return;
    var t = FW.I18n.t, layer = $('tutLayer'), hand = $('tutHand'), card = $('tutCard');
    layer.className = '';
    $('tutSkip').textContent = t(mode === 'hand' ? 'tut.skip' : 'tut.gotit');
    if (mode === 'card') {
      hand.setAttribute('class', 'hidden');
      $('tutText').textContent = t(CARD_TEXT[key]);
      var glow = key === 't2';
      $('btnUndo').classList.toggle('tut-glow', glow);
      $('btnRestart').classList.toggle('tut-glow', glow);
      return;
    }
    $('tutText').textContent = t(step === 'tap' ? 'tut.tap' : 'tut.swipe');
    var g = api.geom({ axis: def.hint.axis, at: def.hint.at }), cs = api.cs();
    if (!g) { hand.setAttribute('class', 'hidden'); return; }
    var mx = (g.x1 + g.x2) / 2, my = (g.y1 + g.y2) / 2, vx = 0, vy = 0, s = def.hint.side;
    if (s === 'left') vx = 1; else if (s === 'right') vx = -1; else if (s === 'top') vy = 1; else vy = -1;
    var len = cs * 1.1;
    hand.style.setProperty('--x0', mx + 'px'); hand.style.setProperty('--y0', my + 'px');
    hand.style.setProperty('--x1', (mx + vx * len) + 'px'); hand.style.setProperty('--y1', (my + vy * len) + 'px');
    hand.setAttribute('class', step === 'tap' ? 'tap' : 'swipe');
  }

  function start(levelDef, a) {
    stop();
    def = levelDef; api = a;
    key = keyFor(levelDef);
    if (!key || seen(key)) { key = null; return; }
    if (key === 't1' && !(levelDef.hint)) { key = null; return; }
    mode = key === 't1' ? 'hand' : 'card';
    step = 'tap';
    render();
  }

  function onSelect(sel) {
    if (mode !== 'hand') return;
    var want = sameLine(sel, def.hint);
    var next = want ? 'swipe' : 'tap'; // неверное нажатие мягко возвращает к шагу "нажми на линию"
    if (next !== step) { step = next; render(); }
  }

  function onFold() { if (mode) finish(); }

  function skip() { finish(); }

  function reset() {
    try { FW.Storage.setSettings({ tutorialSeen: {} }); } catch (e) { /* ignore */ }
  }

  function init() {
    var b = $('tutSkip');
    if (b) b.onclick = skip;
    FW.I18n.onChange(function () { render(); });
  }

  FW.Tutorial = {
    init: init, start: start, stop: stop, onSelect: onSelect, onFold: onFold, skip: skip, reset: reset,
    layout: render, active: function () { return mode !== null; }, KEYS: KEYS, TIP_KEYS: TIP_KEYS
  };
})(window.FW = window.FW || {});
