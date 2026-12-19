// editor.js - модель редактора уровней и проверка проходимости (чужие ссылки проверяются тем же кодом). Без DOM.
// Модель: { w, h, world, map: ['S─..', ...], pins: [{x,y}], lines: [{axis:'V'|'H', at}] }.
(function (FW) {
  'use strict';

  var MIN = 3, MAX = 6, MAX_DEPTH = 12, MAX_STATES = 20000;
  var UNIQUE = 'SGKDsg';
  // палитра: что можно ставить на клетку ('.' - ластик)
  var PALETTE = ['S', 'G', '─', '│', '┌', '┐', '└', '┘', '├', '┤', '┬', '┴', '┼', '=', '‖', '#', '~', 'O', 'K', 'D', 's', 'g', '.'];

  function rowOf(w, ch) { var r = ''; for (var i = 0; i < w; i++) r += ch; return r; }

  function create(w, h) {
    w = Math.max(MIN, Math.min(MAX, w | 0 || 4)); h = Math.max(MIN, Math.min(MAX, h | 0 || 4));
    var map = [];
    for (var y = 0; y < h; y++) map.push(rowOf(w, '.'));
    return { w: w, h: h, world: 0, map: map, pins: [], lines: [] };
  }

  function copy(m) {
    return {
      w: m.w, h: m.h, world: m.world, map: m.map.slice(),
      pins: m.pins.map(function (p) { return { x: p.x, y: p.y }; }),
      lines: m.lines.map(function (l) { return { axis: l.axis, at: l.at }; })
    };
  }

  function fromDef(def) {
    var m = { w: def.map[0].length, h: def.map.length, world: def.world || 0, map: def.map.slice(), pins: [], lines: [] };
    (def.pins || []).forEach(function (p) { m.pins.push({ x: p.x, y: p.y }); });
    (def.lines || []).forEach(function (l) { m.lines.push({ axis: l.axis, at: l.at }); });
    return m;
  }

  function get(m, x, y) { return m.map[y].charAt(x); }
  function put(m, x, y, ch) { var r = m.map[y]; m.map[y] = r.slice(0, x) + ch + r.slice(x + 1); }
  function inside(m, x, y) { return x >= 0 && y >= 0 && x < m.w && y < m.h; }
  function count(m, ch) { var n = 0; for (var y = 0; y < m.h; y++) for (var x = 0; x < m.w; x++) if (get(m, x, y) === ch) n++; return n; }

  // поставить символ; уникальные (старт, финиш, ключ, дверь) переезжают, порталов не больше двух. -> true, если что-то изменилось
  function setCell(m, x, y, ch) {
    if (!inside(m, x, y) || PALETTE.indexOf(ch) < 0 || get(m, x, y) === ch) return false;
    var cx, cy;
    if (UNIQUE.indexOf(ch) >= 0) {
      for (cy = 0; cy < m.h; cy++) for (cx = 0; cx < m.w; cx++) if (get(m, cx, cy) === ch) put(m, cx, cy, '.');
    } else if (ch === 'O' && count(m, 'O') >= 2) {
      var done = false;
      for (cy = 0; cy < m.h && !done; cy++) for (cx = 0; cx < m.w && !done; cx++) if (get(m, cx, cy) === 'O') { put(m, cx, cy, '.'); done = true; }
    }
    put(m, x, y, ch);
    return true;
  }

  function pinIndex(m, x, y) {
    for (var i = 0; i < m.pins.length; i++) if (m.pins[i].x === x && m.pins[i].y === y) return i;
    return -1;
  }
  function togglePin(m, x, y) {
    if (!inside(m, x, y)) return false;
    var i = pinIndex(m, x, y);
    if (i >= 0) m.pins.splice(i, 1); else m.pins.push({ x: x, y: y });
    return true;
  }
  function setPin(m, x, y, on) {
    if (!inside(m, x, y)) return false;
    var i = pinIndex(m, x, y);
    if (on && i < 0) { m.pins.push({ x: x, y: y }); return true; }
    if (!on && i >= 0) { m.pins.splice(i, 1); return true; }
    return false;
  }

  function lineIndex(m, axis, at) {
    for (var i = 0; i < m.lines.length; i++) if (m.lines[i].axis === axis && m.lines[i].at === at) return i;
    return -1;
  }
  // линия сгиба между столбцами (V, at = 1..w-1) или строками (H, at = 1..h-1)
  function toggleLine(m, axis, at) {
    var max = (axis === 'V' ? m.w : m.h) - 1;
    if ((axis !== 'V' && axis !== 'H') || at < 1 || at > max) return false;
    var i = lineIndex(m, axis, at);
    if (i >= 0) m.lines.splice(i, 1);
    else { if (m.lines.length >= 10) return false; m.lines.push({ axis: axis, at: at }); }
    return true;
  }

  // изменить размер; клетки, булавки и линии за границей отбрасываются
  function resize(m, w, h) {
    w = Math.max(MIN, Math.min(MAX, w | 0)); h = Math.max(MIN, Math.min(MAX, h | 0));
    var map = [];
    for (var y = 0; y < h; y++) {
      var r = y < m.h ? m.map[y].slice(0, w) : '';
      while (r.length < w) r += '.';
      map.push(r);
    }
    m.map = map; m.w = w; m.h = h;
    m.pins = m.pins.filter(function (p) { return p.x < w && p.y < h; });
    m.lines = m.lines.filter(function (l) { return l.at <= (l.axis === 'V' ? w : h) - 1; });
    return m;
  }

  function clear(m) {
    var f = create(m.w, m.h);
    m.map = f.map; m.pins = []; m.lines = [];
    return m;
  }

  function toDef(m) {
    return { world: m.world, map: m.map.slice(), pins: m.pins.map(function (p) { return { x: p.x, y: p.y }; }), lines: m.lines.map(function (l) { return { axis: l.axis, at: l.at }; }) };
  }

  // Причина, почему уровень не принять, - без решателя (быстрая проверка состава). -> код причины или null
  function composition(m) {
    if (count(m, 'S') === 0) return 'noStart';
    if (count(m, 'G') === 0) return 'noGoal';
    if (count(m, 's') !== count(m, 'g')) return 'pair';
    if (count(m, 'O') === 1) return 'portals';
    if (!m.lines.length) return 'noLines';
    return null;
  }

  // Полная проверка готового уровня (def: { world, map, pins, lines }).
  // -> { ok:true, folds, target, hint, code } или { ok:false, reason }
  function analyze(def) {
    var code = FW.Codec.encode(def);
    if (!code) return { ok: false, reason: 'invalid' };
    var level = { id: 0, world: def.world || 0, map: def.map, pins: def.pins || [], lines: def.lines };
    var res;
    try { res = FW.Solver.solveState(FW.Game.createLevelState(level), MAX_DEPTH, MAX_STATES); }
    catch (e) { return { ok: false, reason: 'invalid' }; }
    if (res && res.tooBig) return { ok: false, reason: 'tooBig' };
    if (!res) return { ok: false, reason: 'unsolvable' };
    if (res.minFolds === 0) return { ok: false, reason: 'already' };
    return { ok: true, folds: res.minFolds, target: res.minFolds, hint: res.solution[0], code: code };
  }

  // проверка модели редактора
  function check(m) {
    var r = composition(m);
    if (r) return { ok: false, reason: r };
    return analyze(toDef(m));
  }

  // уровень для игры из проверенного результата
  function playable(def, result) {
    return {
      id: 0, world: def.world || 0, target: result.target, hint: result.hint,
      lines: def.lines.map(function (l) { return { axis: l.axis, at: l.at }; }), map: def.map.slice(),
      pins: (def.pins || []).map(function (p) { return { x: p.x, y: p.y }; })
    };
  }

  // код чужой ссылки -> { ok, def, level, folds } | { ok:false, reason }
  function fromCode(code) {
    var def = typeof code === 'string' ? FW.Codec.decode(code) : null;
    if (!def) return { ok: false, reason: 'bad' };
    var r = analyze(def);
    if (!r.ok) return { ok: false, reason: r.reason === 'unsolvable' || r.reason === 'already' || r.reason === 'tooBig' ? r.reason : 'bad' };
    return { ok: true, def: def, level: playable(def, r), folds: r.folds, code: r.code };
  }

  FW.Editor = {
    MIN: MIN, MAX: MAX, PALETTE: PALETTE, create: create, copy: copy, fromDef: fromDef, get: get, setCell: setCell,
    togglePin: togglePin, setPin: setPin, toggleLine: toggleLine, resize: resize, clear: clear, toDef: toDef,
    composition: composition, analyze: analyze, check: check, playable: playable, fromCode: fromCode, count: count
  };
})(window.FW = window.FW || {});
