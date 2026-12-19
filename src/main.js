// main.js - точка входа и контроллер: ввод, переходы состояний, связка логики с отрисовкой.
// Логика (game.js/folding.js) считает состояние ДО анимации; renderer/animations только показывают.
(function (FW) {
  'use strict';
  var G = FW.Game, R = FW.Renderer, A = FW.Animations, UI = FW.UI, LM = FW.LevelManager;

  var canvas, ctx, wrap;
  var cssW = 360, cssH = 400, dpr = 1, cs = 40;
  var nowMs = 0;

  var levelIndex = 0, levelDef = null;
  var state = null, moveStack = [];
  var selected = null, hoverMove = null, hint = null;
  var route = null, walk = null, foldAnim = null;
  var previewMove = null, confetti = null; // превью складываемой половины; частицы победы
  var pinWobble = null; // { move, p }: короткое покачивание булавок блокирующей половины
  var xfade = null; // кроссфейд: снимок прежней доски {img, p}
  var settleAnim = null; // { pos0, cs0, p }: после сгиба доска плавно едет в центр и масштабируется под область

  // ---------- вспомогательное ----------
  function locked() { return A.busy() || UI.isOpen(); }

  // размер клетки для текущей доски (пересчитывается после каждого сгиба)
  function curCs() { return R.fitCs(state.board, cssW, cssH); }

  function resize() {
    var rect = wrap.getBoundingClientRect();
    cssW = Math.max(100, Math.floor(rect.width));
    cssH = Math.max(100, Math.floor(rect.height));
    dpr = window.devicePixelRatio || 1;
    needTutLayout = true;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    requestRender();
  }

  var needTutLayout = false;

  function makeView(now) {
    var fit = curCs();
    var v = {
      cssW: cssW, cssH: cssH, dpr: dpr, cs: fit, time: now / 1000, state: state,
      world: levelDef ? (levelDef.world || 0) : 0, levelId: levelDef ? levelDef.id : 1,
      selected: selected, hoverMove: hoverMove, previewMove: previewMove, confetti: confetti, pinWobble: pinWobble, hint: null, route: route, walk: walk, foldAnim: foldAnim
    };
    if (foldAnim) {
      v.cs = foldAnim.cs; // на время сгиба масштаб фиксирован
      v.pos = R.centerPos(v, state.board);
    } else if (settleAnim) {
      var e = A.easeInOutCubic(settleAnim.p), end = R.centerPos(v, state.board);
      v.cs = settleAnim.cs0 + (fit - settleAnim.cs0) * e;
      v.pos = { x: settleAnim.pos0.x + (end.x - settleAnim.pos0.x) * e, y: settleAnim.pos0.y + (end.y - settleAnim.pos0.y) * e };
    } else {
      v.pos = R.centerPos(v, state.board);
    }
    if (hint) {
      if (now < hint.until) {
        var fadeOut = A.clamp((hint.until - now) / 300, 0, 1);
        var pulse = 0.5 - 0.5 * Math.cos(2 * Math.PI * (now - hint.start) / 800); // три пульса по 0.8 с
        v.hint = { move: hint.move, alpha: fadeOut * (0.25 + 0.75 * pulse) };
      } else hint = null;
    }
    return v;
  }

  function updateHud() {
    UI.setCounter(state.folds, levelDef.target);
    UI.setStars(LM.getStars(levelIndex));
    UI.setUndoDim(state.history.length === 0);
    UI.showTip(state.folds === 0 && levelDef.tip && !FW.Tutorial.active() ? FW.I18n.t(levelDef.tip) : null);
  }

  function resetTransient() {
    selected = null; hoverMove = null; hint = null; route = null; walk = null; foldAnim = null; settleAnim = null; previewMove = null; confetti = null; pinWobble = null;
  }

  // ---------- уровни ----------
  var tutApi = {
    geom: function (line) { if (!state) return null; var v = makeView(nowMs), a = R.arrowAnchor(v, line); return { x1: a.x, y1: a.y, x2: a.x, y2: a.y }; },
    cs: function () { return curCs(); },
    refresh: function () { updateHud(); }
  };

  // тема мира -> CSS-переменные (фон, шапка, кнопки, подсказка)
  function applyTheme(world) {
    UI.applyTheme(world); // CSS-переменные и фон-пейзаж (ui.js, scenery.js)
  }

  function loadLevel(i) {
    i = Math.max(0, Math.min(LM.count() - 1, i | 0));
    var snap = null;
    if (state && canvas.width > 0 && !UI.currentScreen()) { // снимок прежней доски для плавной смены
      try {
        snap = document.createElement('canvas'); snap.width = canvas.width; snap.height = canvas.height;
        snap.getContext('2d').drawImage(canvas, 0, 0);
      } catch (e) { snap = null; }
    }
    A.cancelAll();
    levelIndex = i;
    levelDef = LM.get(i);
    state = G.createLevelState(levelDef);
    moveStack = [];
    resetTransient();
    UI.hideOverlay();
    applyTheme(levelDef.world || 0);
    FW.Audio.setWorld(levelDef.world || 0);
    xfade = null;
    if (snap) {
      xfade = { img: snap, p: 0 };
      A.tween({ dur: 250, lock: false, update: function (p) { if (xfade) xfade.p = p; }, done: function () { xfade = null; } });
    }
    FW.Tutorial.start(levelDef, tutApi);
    UI.setLevel(LM.worldName(i), i + 1);
    updateHud();
    requestRender();
  }

  function restart() {
    if (locked()) return false;
    if (state.folds === 0 && !walk) { UI.toast(FW.I18n.t('toast.already')); return false; }
    state = G.restart(state);
    moveStack = [];
    resetTransient();
    updateHud();
    requestRender();
    return true;
  }

  // после сгиба: доска из текущего положения/масштаба плавно едет в центр и подгоняется под свободное место
  function settle(pos0, cs0, cb) {
    var end = R.centerPos({ cssW: cssW, cssH: cssH, cs: curCs() }, state.board);
    if (Math.abs(pos0.x - end.x) < 0.5 && Math.abs(pos0.y - end.y) < 0.5 && Math.abs(cs0 - curCs()) < 0.5) { cb(); return; }
    settleAnim = { pos0: pos0, cs0: cs0, p: 0 };
    A.tween({
      dur: 280, lock: true,
      update: function (p) { settleAnim.p = p; },
      done: function () { settleAnim = null; cb(); }
    });
  }

  function afterFold() {
    updateHud();
    if (!G.isSolved(state)) return;
    route = FW.Pathfinding.findRoute(state.board);
    walk = { p: 0 };
    var dur = Math.max(400, FW.Pathfinding.routeUnits(route) * 150); // прыжок через портал идёт вдвое дольше (~300 мс)
    A.tween({
      dur: dur, lock: true,
      update: function (p) {
        walk.p = p;
        var seg = FW.Pathfinding.locate(route, p), si = seg.i;
        if (si !== walk.si) {
          if (seg.jump) FW.Audio.portal(); else if (walk.si !== undefined) FW.Audio.step();
          walk.si = si;
        }
      },
      done: function () {
        walk.p = 1;
        startConfetti(showWin);
      }
    });
  }

  // конфетти над доской: ~60 бумажных обрывков, 0.9 с; потом окно победы. Цикл рендера держится только на этом твине.
  function startConfetti(cb) {
    var v = makeView(nowMs), b = state.board, cs = v.cs, i, seed = 12345 + state.folds * 77;
    function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    var cols = (FW.Themes.get(levelDef.world || 0).confetti || ['#ff5d73', '#ffd23f', '#4fc3f7', '#7bd88f', '#ff9a3c', '#ffffff']);
    var parts = [], gx = v.pos.x + b.w * cs / 2, gy = v.pos.y + b.h * cs / 2;
    var goalCell = null;
    for (i = 0; i < b.cells.length; i++) if (b.cells[i].type === 'goal') goalCell = { x: i % b.w, y: Math.floor(i / b.w) };
    if (goalCell) { gx = v.pos.x + (goalCell.x + 0.5) * cs; gy = v.pos.y + (goalCell.y + 0.5) * cs; }
    for (i = 0; i < 60; i++) {
      var burst = i < 30, w = cs * (0.1 + rnd() * 0.08);
      parts.push({
        x: burst ? gx : v.pos.x + rnd() * b.w * cs,
        y: burst ? gy : v.pos.y - cs * (0.2 + rnd() * 0.8),
        vx: burst ? (rnd() - 0.5) * cs * 7 : (rnd() - 0.5) * cs * 1.5,
        vy: burst ? -cs * (3 + rnd() * 4) : cs * (0.5 + rnd() * 2),
        r: rnd() * 6.28, vr: (rnd() - 0.5) * 16, w: w, h: w * (0.5 + rnd() * 0.5),
        col: cols[Math.floor(rnd() * cols.length)]
      });
    }
    for (i = 0; i < 50; i++) { // досыпается под окном победы
      var w2 = cs * (0.1 + rnd() * 0.08);
      parts.push({
        t0: 0.5 + rnd() * 0.9,
        x: rnd() * cssW, y: -10 - rnd() * 40,
        vx: (rnd() - 0.5) * cs * 1.5, vy: cs * (0.5 + rnd() * 1.5),
        r: rnd() * 6.28, vr: (rnd() - 0.5) * 16, w: w2, h: w2 * (0.5 + rnd() * 0.5),
        col: cols[Math.floor(rnd() * cols.length)]
      });
    }
    FW.Audio.win();
    var dur = 2; // конфетти идёт 2 с; окно победы появляется через ~0.9 с, потом кадры прекращаются
    var c = { t: 0, dur: dur, parts: parts };
    confetti = c;
    A.tween({ // сам показ: блокирует ввод до окна победы
      dur: 900, lock: true,
      update: function () {},
      done: function () { cb(); }
    });
    A.tween({
      dur: dur * 1000, lock: false,
      update: function (p) { c.t = p * dur; },
      done: function () { if (confetti === c) confetti = null; requestRender(); }
    });
  }

  function showWin() {
    var stars = G.stars(state.folds, levelDef.target);
    LM.saveStars(levelIndex, stars);
    UI.setStars(LM.getStars(levelIndex), true);
    for (var si = 0; si < stars; si++) FW.Audio.star(si, 0.25 + si * 0.3);
    UI.showWin({ stars: stars, folds: state.folds, target: levelDef.target, last: LM.isLast(levelIndex), allDone: LM.allDone() });
  }

  // ---------- действия ----------
  // ход заблокирован булавкой: свой тост и короткое (350 мс) покачивание булавок; ввод не блокируется, после покачивания кадры не идут
  function pinBlocked(move) {
    UI.toast(FW.I18n.t('toast.pinned'));
    var w = { move: move, p: 0 };
    pinWobble = w;
    A.tween({
      dur: 350, lock: false,
      update: function (p) { w.p = p; },
      done: function () { if (pinWobble === w) pinWobble = null; }
    });
    requestRender();
  }

  function doFold(move) {
    if (locked()) return false;
    var ns = G.applyMove(state, move);
    if (!ns) {
      FW.Audio.invalid();
      if (FW.Folding.blockedByPin(state, move)) pinBlocked(move); else UI.toast(FW.I18n.t('toast.noFold'));
      return false;
    }
    selected = null; hoverMove = null; hint = null; route = null; walk = null;
    UI.vibrate(25);
    FW.Tutorial.onFold();
    FW.Audio.fold();
    var prev = state;
    foldAnim = { fromBoard: prev.board, toBoard: ns.board, move: move, p: 0, reverse: false, cs: curCs() };
    A.tween({
      dur: 450, lock: true,
      update: function (p) { foldAnim.p = p; },
      done: function () {
        var v = makeView(nowMs);
        var g = R.foldGeometry(v, foldAnim);
        state = ns;
        moveStack.push(move);
        var cs0 = foldAnim.cs;
        foldAnim = null;
        settle(g.toPos, cs0, afterFold);
      }
    });
    return true;
  }

  function undo() {
    if (locked()) return false;
    if (!state.history.length) { FW.Audio.invalid(); UI.toast(FW.I18n.t('toast.nothingUndo')); return false; }
    var prev = G.undo(state), cur = state, mv = moveStack.pop();
    selected = null; hoverMove = null; hint = null; route = null; walk = null;
    if (!mv) { state = prev; updateHud(); requestRender(); return true; }
    foldAnim = { fromBoard: prev.board, toBoard: cur.board, move: mv, p: 1, reverse: true, cs: curCs() };
    FW.Audio.fold();
    A.tween({
      dur: 420, lock: true,
      update: function (p) { foldAnim.p = 1 - p; },
      done: function () {
        var v = makeView(nowMs);
        var g = R.foldGeometry(v, foldAnim);
        state = prev;
        var cs0 = foldAnim.cs;
        foldAnim = null;
        settle(g.fromPos, cs0, updateHud);
      }
    });
    return true;
  }

  function showHint() {
    if (locked()) return;
    if (state.folds > 0) { UI.toast(FW.I18n.t('toast.hintStart')); return; }
    selected = null;
    hint = { move: levelDef.hint, start: performance.now(), until: performance.now() + 2400 + 300 };
    requestRender();
  }

  function openLevels() { UI.showLevels(LM.worldOf(levelIndex)); }
  function openMainMenu() { UI.showScreen('Menu'); }
  function startLevel(i) { loadLevel(i); UI.hideScreens(); }

  function pause() {
    if (UI.isOpen()) return;
    UI.showPause();
  }

  // ---------- ввод ----------
  var drag = null;

  function localXY(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function arrowAt(p) {
    if (!selected || locked() || !state) return null;
    var v = makeView(nowMs), arrows = R.arrowsFor(v, selected);
    for (var i = 0; i < arrows.length; i++) {
      var dx = p.x - arrows[i].cx, dy = p.y - arrows[i].cy;
      if (Math.sqrt(dx * dx + dy * dy) <= arrows[i].hr) return arrows[i];
    }
    return null;
  }

  function setPreview(mv) {
    var a = previewMove, same = (!a && !mv) || (a && mv && a.axis === mv.axis && a.at === mv.at && a.side === mv.side);
    previewMove = mv;
    if (!same) requestRender();
  }

  // какой ход означает жест (без выполнения): { line, move, valid }
  function resolveSwipe(dx, dy, sx, sy) {
    var horizontal = Math.abs(dx) >= Math.abs(dy);
    var axis = horizontal ? 'V' : 'H';
    var side = horizontal ? (dx > 0 ? 'left' : 'right') : (dy > 0 ? 'top' : 'bottom');
    var v = makeView(nowMs), line = null, best = 1e9, i;
    if (selected && selected.axis === axis) line = selected;
    else {
      for (i = 0; i < state.lines.length; i++) {
        var ln = state.lines[i];
        if (ln.axis !== axis) continue;
        var g = R.lineGeometry(v, ln);
        var dist = axis === 'V' ? Math.abs(sx - g.x1) : Math.abs(sy - g.y1);
        if (dist < best) { best = dist; line = ln; }
      }
    }
    if (!line) return { line: null, move: null, valid: false };
    var mv = { axis: line.axis, at: line.at, side: side };
    return { line: line, move: mv, valid: FW.Folding.canFold(state, mv) };
  }

  function onDown(e) {
    if (locked()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    var p = localXY(e);
    drag = { id: e.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    var a = arrowAt(p);
    if (a) setPreview(a.move); // нажата кнопка-стрелка: подсветить половину, которая поедет
  }

  function onMove(e) {
    var p = localXY(e);
    if (drag && drag.id === e.pointerId) {
      drag.x = p.x; drag.y = p.y;
      var dx = p.x - drag.sx, dy = p.y - drag.sy;
      if (Math.sqrt(dx * dx + dy * dy) >= 10) {
        var r = resolveSwipe(dx, dy, drag.sx, drag.sy);
        setPreview(r.valid ? r.move : null); // свайп начат: подсветить половину, которая поедет
      } else if (!arrowAt({ x: drag.sx, y: drag.sy })) setPreview(null);
      return;
    }
    // наведение мыши на кнопку-стрелку
    var prevHover = hoverMove, a = arrowAt(p);
    hoverMove = a ? a.move : null;
    if ((prevHover && prevHover.side) !== (hoverMove && hoverMove.side)) requestRender();
  }

  function onUp(e) {
    if (!drag || drag.id !== e.pointerId) return;
    var d = drag;
    drag = null;
    setPreview(null);
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (locked()) return;
    var p = localXY(e);
    var dx = p.x - d.sx, dy = p.y - d.sy;
    if (Math.sqrt(dx * dx + dy * dy) < 16) tap(p.x, p.y);
    else swipe(dx, dy, d.sx, d.sy);
  }

  function onCancel(e) {
    if (drag && drag.id === e.pointerId) { drag = null; setPreview(null); }
  }

  function tap(x, y) {
    requestRender();
    var v = makeView(nowMs), i;
    if (selected) {
      var arrows = R.arrowsFor(v, selected);
      for (i = 0; i < arrows.length; i++) {
        var a = arrows[i], ddx = x - a.cx, ddy = y - a.cy;
        if (Math.sqrt(ddx * ddx + ddy * ddy) <= a.hr) { doFold(a.move); return; }
      }
    }
    var ln = R.hitLine(v, x, y);
    if (ln) {
      selected = R.sameLine(ln, selected) ? null : { axis: ln.axis, at: ln.at };
      hint = null;
    } else {
      selected = null;
    }
    FW.Tutorial.onSelect(selected);
  }

  function swipe(dx, dy, sx, sy) {
    requestRender();
    var r = resolveSwipe(dx, dy, sx, sy);
    if (!r.line) { UI.toast(FW.I18n.t('toast.noLine')); return; }
    if (!r.valid) {
      FW.Audio.invalid();
      selected = { axis: r.line.axis, at: r.line.at };
      if (r.move && FW.Folding.blockedByPin(state, r.move)) pinBlocked(r.move); else UI.toast(FW.I18n.t('toast.otherSide'));
      return;
    }
    doFold(r.move);
  }

  function onKey(e) {
    var code = e.code, panel = UI.currentPanel();
    if (code === 'Escape') {
      e.preventDefault();
      if (UI.currentScreen()) UI.back();
      else if (panel === 'Pause') UI.hideOverlay();
      else if (!panel) pause();
      return;
    }
    if (UI.isOpen()) return;
    if (code === 'KeyZ' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); restart(); }
  }

  // ---------- запуск ----------
  // Отрисовка по требованию: кадр планируется только при изменении (ввод, resize, состояние) и
  // продолжает идти лишь пока есть твины или подсказка. В простое таймеров нет.
  // Запасной одноразовый setTimeout нужен на случай, когда rAF не вызывается (фоновая вкладка/бот).
  var pending = 0, seq = 0;
  function needsLoop() { return A.active() || hint !== null; }
  function run(id) {
    if (pending !== id) return;
    pending = 0;
    nowMs = performance.now();
    A.update(nowMs);
    R.render(ctx, makeView(nowMs));
    if (needTutLayout) { needTutLayout = false; FW.Tutorial.layout(); }
    if (xfade) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1 - xfade.p;
      ctx.drawImage(xfade.img, 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    }
    if (needsLoop()) requestRender();
  }
  function requestRender() {
    if (pending) return;
    var id = ++seq;
    pending = id;
    window.requestAnimationFrame(function () { run(id); });
    window.setTimeout(function () { run(id); }, 40);
  }

  function init() {
    FW.I18n.init();
    FW.Tutorial.init();
    FW.Audio.init();
    canvas = document.getElementById('board');
    wrap = document.getElementById('boardWrap');
    ctx = canvas.getContext('2d');

    UI.init({
      onTutorialAgain: function () { FW.Tutorial.reset(); startLevel(0); },
      onLanguage: function () { UI.setLevel(LM.worldName(levelIndex), levelIndex + 1); updateHud(); },
      onBack: openLevels,
      currentLevel: function () { return levelIndex; },
      onStartLevel: startLevel,
      onPlay: function () { startLevel(LM.nextPlayable()); },
      onProgressReset: function () { UI.setStars(LM.getStars(levelIndex)); },
      onPause: pause,
      onUndo: undo,
      onRestart: restart,
      onHint: showHint,
      onResume: function () { UI.hideOverlay(); },
      onPauseRestart: function () { UI.hideOverlay(); restart(); },
      onMenu: openMainMenu,
      onNext: function () {
        UI.hideOverlay();
        if (LM.isLast(levelIndex)) openMainMenu(); else loadLevel(levelIndex + 1);
      },
      onRetry: function () {
        UI.hideOverlay();
        state = G.restart(state); moveStack = []; resetTransient(); updateHud(); requestRender();
      }
    });

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('keydown', onKey);

    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    if (window.ResizeObserver) new window.ResizeObserver(resize).observe(wrap);

    resize();
    loadLevel(LM.nextPlayable());
    UI.showScreen('Menu');
    document.addEventListener('visibilitychange', requestRender);
    A.onStart = requestRender;
    resize();
    requestRender();
  }

  FW.debug = {
    getState: function () {
      return {
        levelIndex: levelIndex, level: levelDef.id, target: levelDef.target, folds: state.folds,
        board: FW.Board.serialize(state.board), width: state.board.w, height: state.board.h,
        lines: state.lines.slice(), solved: G.isSolved(state), busy: A.busy(),
        overlay: UI.currentPanel(), screen: UI.currentScreen(), selected: selected
      };
    },
    loadLevel: function (i) { startLevel(i); },
    doMove: function (move) { return doFold(move); },
    undo: undo,
    restart: restart,
    selectLine: function (line) { selected = line; requestRender(); },
    previewMove: function (mv) { setPreview(mv || null); },
    showScreen: function (name) {
      if (name && ['Menu', 'Worlds', 'Levels', 'Settings'].indexOf(name) < 0) {
        console.error('FW.debug.showScreen: неизвестный экран "' + name + '" (допустимо: Menu, Worlds, Levels, Settings или пусто)');
        return;
      }
      UI.showScreen(name || null);
      requestRender();
    },
    resetProgress: function () { FW.Storage.reset(); UI.setStars(LM.getStars(levelIndex)); requestRender(); },
    setSpeed: A.setSpeed
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.FW = window.FW || {});
