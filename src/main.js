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
  var route = null, walk = null, route2 = null, walk2 = null, foldAnim = null;
  var pendingWin = null, winCommitted = false, foldTarget = null; // победа записывается сразу при решении (commitWin), окно только показывает
  var mode = 'normal', meta = {}, oneDoneToast = false; // режим: normal | daily | custom | friend
  var hintCache = null, undoGlow = false;
  var previewMove = null, confetti = null; // превью складываемой половины; частицы победы
  var deadToast = false;
  var blocked = null, lastStatus = null, reachCache = null; // blocked: { cells, t } вспышка мешающих клеток; reachCache: { board, val }
  var pinWobble = null; // { move, p }: короткое покачивание булавок блокирующей половины
  var xfade = null; // кроссфейд: снимок прежней доски {img, p}
  var settleAnim = null; // { pos0, cs0, p }: после сгиба доска плавно едет в центр и масштабируется под область

  // ---------- вспомогательное ----------
  function locked() { return A.busy() || UI.isOpen() || extPaused; }
  // ---------- площадка (FW.Platform) ----------
  // Без platform.js или на обычном сайте всё работает как раньше: пустышки, рекламы нет, ссылки обычные.
  var NOOP = {
    name: 'web', init: function (cb) { cb(); }, lang: function () { return null; }, startPayload: function () { return ''; }, link: function () { return null; },
    ready: function () {}, gameplay: function () {}, hasRewarded: function () { return false; }, rewarded: function (cb) { cb(false); },
    interstitial: function (cb) { cb(); }, onPause: function () {}, onResume: function () {}, saved: function () {}
  };
  function plat() { return FW.Platform || NOOP; }
  function isYandex() { return plat().name === 'yandex'; }
  // ссылка для текста «Поделиться»: площадка (может быть '' - ссылки нет), иначе обычная web
  function urlOr(kind, value) { return FW.Share.urlFor(kind, value); }
  var focused = true, extPaused = false, adBusy = false, hintsLeft = 3, bootPayload = '';
  var ads = { wins: 0, last: Date.now(), viaLink: false }; // полноэкранная реклама: не чаще раза в 3 победы и в 3 минуты
  // геймплей идёт, только когда игрок видит поле: нет экрана/окна, не решено, вкладка и окно активны, нет рекламы
  function syncGameplay() {
    if (!readySent) return;
    var on = !!state && !UI.isOpen() && !G.isSolved(state) && !document.hidden && focused && !extPaused;
    try { plat().gameplay(on); } catch (e) { /* ignore */ }
  }
  function setExtPause(on) { extPaused = on; FW.Audio.hold('ext', on); syncGameplay(); }
  function setFocus(on) { focused = on; FW.Audio.hold('blur', !on); syncGameplay(); }
  function interstitialOk() {
    return isYandex() && mode === 'normal' && !meta.trial && !ads.viaLink && levelIndex >= 5 && ads.wins >= 3 && Date.now() - ads.last >= 180000;
  }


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
    // смена размера холста очищает его: рисуем сразу, иначе кадр, показанный до ближайшего rAF, уйдёт на экран пустым
    if (state && levelDef && ctx) { pending = ++seq; run(seq); } else requestRender();
  }

  var needTutLayout = false;

  function makeView(now) {
    var fit = curCs();
    var v = {
      cssW: cssW, cssH: cssH, dpr: dpr, cs: fit, time: now / 1000, state: state,
      world: levelDef ? (levelDef.world || 0) : 0, levelId: levelDef ? levelDef.id : 1,
      selected: selected, hoverMove: hoverMove, previewMove: previewMove, confetti: confetti, pinWobble: pinWobble, blocked: blocked, reach: getReach(), dead: derived().dead, missing: derived().missing, hint: null, route: route, walk: walk, route2: route2, walk2: walk2, outfit: FW.Outfits ? FW.Outfits.current() : null, foldAnim: foldAnim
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

  function stars() { return mode === 'normal' ? LM.getStars(levelIndex) : 0; }

  // подсвечивает кнопку «Отмена» (подсказка «отсюда не дойти»); снимается любым действием, таймеров нет
  function setUndoGlow(on) {
    undoGlow = on;
    var b = document.getElementById('btnUndo');
    if (b) b.classList.toggle('tut-glow', on);
  }

  function boardHasWater(b) {
    for (var i = 0; i < b.cells.length; i++) if (b.cells[i].type === FW.Board.TYPES.WATER) return true;
    return false;
  }
  function updateHud() {
    UI.setCounter(state.folds, levelDef.target);
    UI.setStars(stars());
    UI.setUndoDim(state.history.length === 0);
    UI.setHint(hintGated() ? (hintsLeft > 0 ? 'count' : 'ad') : 'plain', hintsLeft);
    var deadNow = derived().dead && state.history.length > 0; // тупик: Отмена светится, пока он не снят
    if (deadNow) setUndoGlow(true); else if (undoGlow) setUndoGlow(false);
    var mech = /^tip\.(pin|portal|key|two)$/.test(levelDef.tip || ''); // подсказки механик живут и после первого сгиба
    if (mode === 'daily' && meta.newcomer && state.folds === 0 && !FW.Tutorial.active()) { UI.showTip(FW.I18n.t('tip.newcomer')); return; } // открыл ссылку, ещё не играл
    if (mode === 'daily' && state.folds === 1 && LM.passedCount() === 0 && boardHasWater(state.board)) { UI.showTip(FW.I18n.t('tip.waterBridge')); return; } // новичок на загадке с водой
    UI.showTip((state.folds === 0 || (mech && state.folds <= 1)) && levelDef.tip && !FW.Tutorial.active() ? FW.I18n.t(levelDef.tip) : null);
  }

  // подписи шапки по режиму
  function refreshTitles() {
    var t = FW.I18n.t;
    if (mode === 'normal' && meta.trial) UI.setTitles(t('trial.title'), '', false);
    else if (mode === 'daily') UI.setTitles(t('mode.daily'), meta.date ? FW.Daily.short(meta.date) : '', false);
    else if (mode === 'custom') UI.setTitles(t('mode.custom'), t('mode.check'), false);
    else if (mode === 'friend') UI.setTitles(t('mode.friend'), '', false);
    else UI.setLevel(LM.worldName(levelIndex), levelIndex + 1);
  }
  // ---------- лента сгибов загадки дня ----------
  // dRun: { rib: ['k'|'u'...], stack: [индексы k], hints, persist }. Копится до первой победы дня; в сохранение пишется только для сегодняшней незамороженной загадки
  var dRun = null, visit = { restarts: 0, undos: 0, hinted: false };
  function dailySave() {
    if (!dRun || !dRun.persist) return;
    try { var d = FW.Storage.getDaily(); d.run = { day: meta.date, rib: dRun.rib.join(''), hints: dRun.hints }; FW.Storage.setDaily(d); } catch (e) { /* ignore */ }
  }
  function dailyInit() {
    dRun = null;
    if (mode !== 'daily') return;
    var D = FW.Daily, dd = FW.Storage.getDaily(), today = D.todayString(), run = { rib: [], stack: [], hints: 0, persist: false };
    if (meta.date === today && !(dd.res && dd.res.day === today)) {
      run.persist = true;
      if (dd.run && dd.run.day === today) { run.rib = dd.run.rib.replace(/k/g, 'u').split(''); run.hints = dd.run.hints; } // прежние сгибы с доски исчезли
    }
    dRun = run;
    dailySave();
  }
  function ribPush() {
    var r = dRun, i;
    if (!r) return;
    if (r.rib.length >= 60) { var k = r.rib.indexOf('u'); if (k < 0) return; r.rib.splice(k, 1); for (i = 0; i < r.stack.length; i++) r.stack[i]--; }
    r.rib.push('k'); r.stack.push(r.rib.length - 1);
    dailySave();
  }
  function ribUndo() { if (dRun && dRun.stack.length) { dRun.rib[dRun.stack.pop()] = 'u'; dailySave(); } }
  function ribRestart() { if (!dRun) return; while (dRun.stack.length) dRun.rib[dRun.stack.pop()] = 'u'; dailySave(); }
  // подсказка о пропуске: после 3 «Заново» или 8 отмен за заход, один раз
  function skipHint() {
    if (mode !== 'normal' || visit.hinted || !LM.canSkip(levelIndex)) return;
    if (visit.restarts >= 3 || visit.undos >= 8) { visit.hinted = true; UI.toast(FW.I18n.t('toast.skipHint'), 4000); }
  }

  // запись победы: звёзды, уровень дня, новые наряды. Ровно один раз за попытку; окно потом лишь показывает pendingWin
  function commitWin(st0) {
    var st = st0 || state;
    if (winCommitted || !st || !G.isSolved(st)) return pendingWin;
    winCommitted = true;
    var stars = G.stars(st.folds, levelDef.target), d = { mode: mode, stars: stars, folds: st.folds, target: levelDef.target, outfits: [] };
    var O = FW.Outfits, before = O.stats();
    if (mode === 'normal') {
      LM.saveStars(levelIndex, stars);
      d.last = LM.isLast(levelIndex); d.allDone = LM.allDone(); if (meta.trial) d.trial = meta.trial; else ads.wins++;
    } else if (mode === 'daily') {
      var D = FW.Daily, today = D.todayString(), dd = FW.Storage.getDaily();
      var x = { n: D.number(meta.date), rib: dRun ? dRun.rib.join('') : '', folds: st.folds, target: levelDef.target, hints: dRun ? dRun.hints : 0,
        date: meta.date, other: meta.date !== today, replay: false, streak: 0, newcomer: LM.passedCount() === 0, legend: (dd.legend | 0) < 3 };
      if (!x.other) { // сегодняшняя: серия и результат дня; первый результат замораживается
        var frozen = dd.res && dd.res.day === today;
        var saved = D.recordWin(dd, meta.date, st.folds);
        if (frozen) { x.rib = dd.res.rib; x.folds = dd.res.folds; x.target = dd.res.target; x.hints = dd.res.hints; x.replay = true; saved.res = dd.res; }
        else saved.res = { day: meta.date, rib: x.rib, hints: x.hints, folds: x.folds, target: x.target };
        if (dd.legend) saved.legend = dd.legend;
        FW.Storage.setDaily(saved); // run не переносится: попытка завершена
        x.streak = D.view(saved, meta.date).streak;
      }
      d.streak = x.streak; d.daily = x;
    }
    try { var pw = FW.Pathfinding.findRoutes(st.board); d.two = !!(pw && pw.b); } catch (e) { d.two = false; }
    d.outfits = O.newly(before, O.stats()).map(function (id) { return FW.I18n.t('outfit.' + id); });
    pendingWin = d; lastWinInfo = d;
    return d;
  }

  // страховка: вкладку закрыли или свернули посреди анимации - дозаписать решённое (повторно не пишется)
  function flushWin() {
    try {
      var st = (foldTarget && G.isSolved(foldTarget)) ? foldTarget : state;
      if (st && G.isSolved(st)) commitWin(st);
    } catch (e) { /* ignore */ }
  }
  // уход с поля в любой момент (назад, меню, другой уровень, ссылка): записать решённое, погасить анимации и окна
  function abandonField() {
    if (state && foldTarget && G.isSolved(foldTarget)) { state = foldTarget; } // сгиб, завершающий уровень, ещё анимировался
    foldTarget = null;
    if (state && G.isSolved(state)) commitWin();
    var done = winCommitted;
    A.cancelAll();
    resetTransient();
    winCommitted = done; // «один раз» - свойство попытки: сбрасывается только новой попыткой (begin/restart/undo)
    UI.hideOverlay(); UI.hideToast();
  }

  function resetTransient() {
    selected = null; hoverMove = null; hint = null; route = null; walk = null; route2 = null; walk2 = null; foldAnim = null; settleAnim = null; previewMove = null; confetti = null; pinWobble = null; blocked = null; lastStatus = null; deadToast = false; pendingWin = null; winCommitted = false; foldTarget = null; setUndoGlow(false);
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
    begin(LM.get(i), "normal", {}, i);
  }

  // общий вход для любого режима: normal (карта уровней), daily, custom (из редактора), friend (по ссылке)
  function begin(def, md, mt, idx) {
    var snap = null;
    if (state && canvas.width > 0 && !UI.currentScreen()) { // снимок прежней доски для плавной смены
      try {
        snap = document.createElement('canvas'); snap.width = canvas.width; snap.height = canvas.height;
        snap.getContext('2d').drawImage(canvas, 0, 0);
      } catch (e) { snap = null; }
    }
    abandonField(); // решённый прежний уровень записывается, твины и окна гасятся
    mode = md; meta = mt || {}; hintCache = null; oneDoneToast = false;
    if (!meta.trial && !booting) clearHash(); // ссылка нужна в адресе только пока идёт пробный сгиб: перезагрузка его не теряет
    UI.setTrial(meta.trial ? meta.trial.kind : null);
    if (md === "normal") levelIndex = idx;
    levelDef = def;
    state = G.createLevelState(levelDef);
    moveStack = [];
    resetTransient();
    UI.hideOverlay();
    visit = { restarts: 0, undos: 0, hinted: false };
    dailyInit();
    applyTheme(levelDef.world || 0);
    FW.Audio.setWorld(levelDef.world || 0);
    xfade = null;
    if (snap) {
      xfade = { img: snap, p: 0 };
      A.tween({ dur: 250, lock: false, update: function (p) { if (xfade) xfade.p = p; }, done: function () { xfade = null; } });
    }
    hintsLeft = 3; // подсказки на уровень: за каждый заход заново
    FW.Tutorial.start(levelDef, tutApi);
    var tsk = document.getElementById('tutSkip'); if (tsk) tsk.style.display = meta.trial ? 'none' : ''; // в пробном сгибе одна кнопка пропуска: «Сразу к…»
    refreshTitles();
    updateHud();
    requestRender();
  }

  function restart() {
    if (locked()) return false;
    if (state.folds === 0 && !walk) { UI.toast(FW.I18n.t('toast.already')); return false; }
    ribRestart(); visit.restarts++;
    state = G.restart(state);
    moveStack = [];
    resetTransient();
    updateHud(); skipHint();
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
    if (!G.isSolved(state)) {
      try { // подсказки вторичны: их ошибка ничего не ломает
        var st = heroStatus(); // кому и чего не хватает: сообщаем при смене состояния
        var dead = FW.Folding.listMoves(state).length === 0 && state.history.length > 0;
        if (dead) { // тупик: складывать некуда
          UI.toast(FW.I18n.t(st ? 'dead.' + st : 'toast.deadEnd'), 4000); deadToast = true; setUndoGlow(true);
        } else if (st && st !== lastStatus) {
          UI.toast(FW.I18n.t('status.' + st));
        }
        if (!dead && !st && !passSeen() && roadPassesBy()) { UI.toast(FW.I18n.t('toast.passBy'), 3200); passMark(); }
        lastStatus = st;
      } catch (e) { lastStatus = null; }
      return;
    }
    var rr = FW.Pathfinding.findRoutes(state.board);
    route = rr.a; walk = { p: 0 };
    route2 = rr.b || null; walk2 = route2 ? { p: 0 } : null;
    commitWin(); // победа записана сразу: уход во время прогулки её не потеряет
    var P = FW.Pathfinding;
    var d1 = Math.max(400, P.routeUnits(route) * 150); // прыжок через портал идёт вдвое дольше (~300 мс)
    var d2 = route2 ? Math.max(400, P.routeUnits(route2) * 150) : 0;
    // routes.first: этот герой идёт первым, второй стартует после него
    var oa = 0, ob = 0;
    if (walk2 && rr.first === 'a') ob = d1; else if (walk2 && rr.first === 'b') oa = d2;
    var dur = Math.max(oa + d1, ob + d2);
    A.tween({
      dur: dur, lock: true,
      update: function (p) {
        var ms = p * dur;
        walk.p = A.clamp((ms - oa) / d1, 0, 1);
        if (walk2) walk2.p = A.clamp((ms - ob) / d2, 0, 1);
        var seg = P.locate(route, walk.p), si = seg.i;
        if (si !== walk.si) {
          if (seg.jump) FW.Audio.portal(); else if (walk.si !== undefined) FW.Audio.step();
          walk.si = si;
        }
      },
      done: function () {
        walk.p = 1; if (walk2) walk2.p = 1;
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

  var lastWinInfo = null;

  function showWin() {
    var d = pendingWin || commitWin();
    if (!d || UI.currentScreen()) return; // ушли с поля - окно не открываем
    if (mode === 'normal') UI.setStars(LM.getStars(levelIndex), true);
    for (var si = 0; si < d.stars; si++) FW.Audio.star(si, 0.25 + si * 0.3);
    UI.showWin(d);
    if (d.daily && d.daily.legend && !d.daily.legendCounted) { // подпись про цвета: первые 3 показа
      d.daily.legendCounted = true;
      try { var lg = FW.Storage.getDaily(); lg.legend = (lg.legend | 0) + 1; FW.Storage.setDaily(lg); } catch (e) { /* ignore */ }
    }
  }

  // заголовок и ссылка для «Поделиться» по режиму
  function shareInfo() {
    var t = FW.I18n.t, S = FW.Share, d = lastWinInfo || { stars: 3, folds: state.folds };
    if (mode === 'daily') return { title: t('share.daily', { d: FW.Daily.short(meta.date) }), stars: d.stars, folds: d.folds, url: urlOr('daily', meta.date) };
    if (mode === 'custom' || mode === 'friend') return { title: t(mode === 'friend' ? 'mode.friend' : 'share.custom'), stars: d.stars, folds: d.folds, url: meta.code ? urlOr('level', meta.code) : urlOr('game', '') };
    return { title: t('share.level', { n: levelIndex + 1 }), stars: d.stars, folds: d.folds, url: urlOr('game', '') };
  }
  function sendShareText(text) {
    FW.Share.send(text, function (r) {
      if (r === 'shared') UI.toast(FW.I18n.t('share.shared'));
      else if (r === 'copied') UI.toast(FW.I18n.t('share.copied'));
      else if (r === 'manual') UI.showShareField(text);
    });
  }
  // «Поделиться» с карточки в меню: первый результат сегодняшней загадки из сохранения
  function shareDailyStored() {
    var D = FW.Daily, today = D.todayString(), dd = FW.Storage.getDaily();
    if (!dd.res || dd.res.day !== today) return;
    sendShareText(FW.Share.buildDaily({ n: D.number(today), rib: dd.res.rib, folds: dd.res.folds, target: dd.res.target, hints: dd.res.hints, streak: D.view(dd, today).streak, date: today, url: urlOr('daily', today) }));
  }
  function doShare() {
    var x = mode === 'daily' && lastWinInfo ? lastWinInfo.daily : null;
    if (x) sendShareText(FW.Share.buildDaily({ n: x.n, rib: x.rib, folds: x.folds, target: x.target, hints: x.hints, streak: x.other ? 0 : x.streak, date: x.date, url: urlOr('daily', x.date) }));
    else sendShareText(FW.Share.buildText(shareInfo()));
  }

  // ---------- режимы: уровень дня, свой уровень, уровень друга ----------
  var levelCache = {};
  // код -> уровень с target и hint от решателя; null, если не открылся
  function levelFromCode(code) {
    if (levelCache[code]) return levelCache[code];
    var r = FW.Editor.fromCode(code);
    if (r.ok) levelCache[code] = r;
    return r;
  }

  function startDaily(dateStr, opts) {
    var date = dateStr || FW.Daily.todayString(), code = FW.Daily.codeFor(date);
    var r = code ? levelFromCode(code) : null;
    if (!r || !r.ok) { UI.toast(FW.I18n.t('link.bad')); return false; }
    var def = r.level;
    begin(def, 'daily', { date: date, code: code, link: !!(opts && opts.link), newcomer: !!(opts && opts.link) && LM.passedCount() === 0 });
    UI.hideScreens();
    return true;
  }
  function startCustom(level, code) { begin(level, 'custom', { code: code }); UI.hideScreens(); }
  function startFriend(level, code) { begin(level, 'friend', { code: code }); UI.hideScreens(); }

  // ссылка вида #daily / #level=КОД: разбираем, убираем хеш из адреса
  function handleHash() {
    var hash = '';
    try { hash = window.location.hash || ''; } catch (e) { hash = ''; }
    if (!hash && bootPayload) { hash = bootPayload; } // ссылка площадки (payload) - как хеш
    bootPayload = '';
    if (!hash) return;
    var p = FW.Share.parseHash(hash);
    if (!p) { clearHash(); return; }
    ads.viaLink = true; // пришёл по ссылке: полноэкранной рекламы в этом заходе нет
    var newbie = LM.passedCount() === 0; // нет пройденных уровней: сначала один пробный сгиб (уровень 1)
    if (p.type === "daily") {
      var rd = FW.Daily.resolveDate(p.date, FW.Daily.todayString());
      if (newbie) startTrial({ kind: 'daily', date: rd.date }); else startDaily(rd.date, { link: true });
      return;
    }
    var r = levelFromCode(p.code);
    if (!r.ok) {
      clearHash();
      UI.toast(FW.I18n.t(r.reason === 'unsolvable' ? 'link.unsolvable' : r.reason === 'already' ? 'link.already' : r.reason === 'tooBig' ? 'link.tooBig' : 'link.bad'));
      return;
    }
    if (newbie) startTrial({ kind: 'level', code: p.code }); else { clearHash(); FW.Screens.openFriend(r); }
  }
  var booting = true, readySent = false;
  function clearHash() {
    try { if (window.location.hash && window.history && window.history.replaceState) window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignore */ }
  }
  // пробный сгиб: уровень 1 как вход в ссылку друга. trial = { kind: 'daily', date } | { kind: 'level', code }; хеш остаётся в адресе до выхода
  function startTrial(trial) {
    begin(LM.get(0), 'normal', { trial: trial }, 0);
    UI.hideScreens();
  }
  // из пробного сгиба (кнопка «Сразу к…» или после победы) - к самой ссылке
  function leaveTrial(trial) {
    UI.hideOverlay();
    if (trial.kind === 'daily') { startDaily(trial.date, { link: true }); return; }
    var r = levelFromCode(trial.code);
    clearHash();
    if (r && r.ok) FW.Screens.openFriend(r); else openMainMenu();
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

  // производные данные состояния: считаются при смене состояния (кэш по объекту state), не на кадр
  var derivedCache = null;
  function derived() {
    if (!state) return { dead: false, missing: { a: false, b: false } };
    if (derivedCache && derivedCache.st === state) return derivedCache.val;
    var dead = false, missing = { a: false, b: false };
    try {
      dead = !G.isSolved(state) && FW.Folding.listMoves(state).length === 0;
      var pr = FW.Pathfinding.findRoutes(state.board);
      if (pr) { missing.a = pr.a === null; missing.b = pr.b !== undefined && pr.b === null; }
    } catch (e) { /* только подсказки */ }
    derivedCache = { st: state, val: { dead: dead, missing: missing } };
    return derivedCache.val;
  }

  function passSeen() { try { return !!FW.Storage.getSettings().tutorialSeen.passBy; } catch (e) { return true; } }
  function passMark() { try { var s = FW.Storage.getSettings().tutorialSeen; s.passBy = true; FW.Storage.setSettings({ tutorialSeen: s }); } catch (e) { /* ignore */ } }
  // «дорога идёт мимо»: у героя без маршрута рядом есть дорога, не соединённая с ним
  function roadPassesBy(st0) {
    var st = st0 || state, pr = FW.Pathfinding.findRoutes(st.board), m = { a: !!pr && pr.a === null, b: !!pr && pr.b === null }, b = st.board, B = FW.Board, T = B.TYPES, dirs = [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]];
    for (var h = 0; h < 2; h++) {
      if (!(h === 0 ? m.a : m.b)) continue;
      var ty = h === 0 ? T.START : T.START2;
      for (var i = 0; i < b.cells.length; i++) {
        if (b.cells[i].type !== ty) continue;
        var x = i % b.w, y = (i - x) / b.w;
        for (var k = 0; k < 4; k++) {
          var nx = x + dirs[k][0], ny = y + dirs[k][1];
          if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) continue;
          var n = b.cells[ny * b.w + nx];
          if (n.type === T.PATH && n.conn !== 0 && !(n.conn & B.opposite(dirs[k][2]))) return true;
        }
      }
    }
    return false;
  }

  // достижимость клеток: считается один раз на доску (смена состояния), не на кадр
  function getReach() {
    if (!state || !FW.Pathfinding || !FW.Pathfinding.reach) return null;
    if (!reachCache || reachCache.board !== state.board) reachCache = { board: state.board, val: FW.Pathfinding.reach(state.board) };
    return reachCache.val;
  }

  // слова-причина по результату Folding.explain
  function whyText(ex) {
    var t = FW.I18n.t;
    if (ex.reason === 'size') return t('why.size');
    if (ex.reason === 'pin') return t('toast.pinned');
    if (ex.reason === 'cover' && ex.types && ex.types.length === 2) {
      var a = ex.types[1], b = ex.types[0], tt = FW.I18n.t;
      var na = 'why.n.' + a, nb = 'why.a.' + b;
      var known = /^(start|start2|goal|goal2|obstacle|water|door|key|portal|bridge|path)$/;
      if (known.test(a) && known.test(b)) {
        var heavy = (a === 'obstacle' || a === 'water' || a === 'door');
        return tt('why.cover', { a: tt(na), v: tt(heavy ? 'why.over' : 'why.lay'), b: tt(nb) });
      }
    }
    return null;
  }

  // мигание мешающих клеток: ~700 мс, потом кадры не идут
  function flashBlocked(cells, move) {
    var b = { cells: cells, t: 0, move: move || null };
    blocked = b;
    A.tween({
      dur: 700, lock: false,
      update: function (p) { b.t = p; },
      done: function () { if (blocked === b) blocked = null; requestRender(); }
    });
    requestRender();
  }

  // запрещённый сгиб: вспышка клеток и причина словами
  function refuse(move, fallbackKey) {
    var ex = FW.Folding.explain ? FW.Folding.explain(state, move) : null;
    if (ex && ex.cells && ex.cells.length) flashBlocked(ex.cells, move);
    if ((ex && ex.reason === 'pin') || (!ex && FW.Folding.blockedByPin(state, move))) { pinBlocked(move); return; }
    UI.toast((ex && whyText(ex)) || FW.I18n.t(fallbackKey));
  }

  // кому и чего не хватает: сообщение только при смене состояния
  function heroStatus(st0) {
    var st = st0 || state;
    var pr = FW.Pathfinding.findRoutes(st.board);
    if (!pr || pr.b === undefined || (pr.a === null) === (pr.b === null)) return null;
    var needFox = pr.a === null, B = FW.Board, T = B.TYPES, hasDoor = false;
    var open = { w: st.board.w, h: st.board.h, cells: [] }; // новая доска с открытой дверью (клетки заморожены - строим новые)
    for (var i = 0; i < st.board.cells.length; i++) {
      var oc = st.board.cells[i], isDoor = oc.type === T.DOOR;
      if (isDoor) hasDoor = true;
      open.cells.push(B.makeCell(isDoor ? T.PATH : oc.type, oc.conn, oc.pin));
    }
    var needKey = false;
    if (hasDoor) {
      var po = FW.Pathfinding.findRoutes(open);
      needKey = !!(po && (needFox ? po.a : po.b));
    }
    return (needFox ? 'fox' : 'panda') + (needKey ? 'Key' : 'Road');
  }

  function doFold(move) {
    if (locked()) return false;
    var ns = G.applyMove(state, move);
    if (!ns) {
      FW.Audio.invalid();
      refuse(move, 'toast.noFold');
      return false;
    }
    selected = null; hoverMove = null; hint = null; route = null; walk = null; route2 = null; walk2 = null; blocked = null; setUndoGlow(false);
    UI.vibrate(25);
    FW.Tutorial.onFold();
    FW.Audio.fold();
    var prev = state;
    foldTarget = ns;
    ribPush();
    if (G.isSolved(ns)) commitWin(ns); // победа записана сразу, до анимации: закрытие вкладки её не потеряет
    foldAnim = { fromBoard: prev.board, toBoard: ns.board, move: move, p: 0, reverse: false, cs: curCs() };
    A.tween({
      dur: 450, lock: true,
      update: function (p) { foldAnim.p = p; },
      done: function () {
        var v = makeView(nowMs);
        var g = R.foldGeometry(v, foldAnim);
        state = ns; foldTarget = null;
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
    ribUndo(); visit.undos++; skipHint();
    selected = null; hoverMove = null; hint = null; route = null; walk = null; route2 = null; walk2 = null; blocked = null; lastStatus = null; pendingWin = null; winCommitted = false; setUndoGlow(false);
    if (deadToast) { deadToast = false; UI.hideToast(); }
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

  // Умная подсказка: решатель считает от ТЕКУЩЕГО состояния (один раз на состояние). Нет решения - говорим об этом и мигаем «Отменой».
  function doHint() { // показывает подсказку; true - подсказка показана (тратится из запаса на площадке с рекламой)
    if (locked()) return false;
    selected = null;
    var key = FW.Board.serialize(state.board) + '|' + JSON.stringify(state.lines);
    if (!hintCache || hintCache.key !== key) {
      var res = null;
      try { res = FW.Solver.solveState(state, 12); } catch (e) { res = null; }
      hintCache = { key: key, res: res };
    }
    var r = hintCache.res, mv = null;
    if (r && r.solution && r.solution.length) mv = r.solution[0];
    else if (r && r.tooBig) { // слишком большой поиск: подсказка только с начала
      if (state.folds > 0) { UI.toast(FW.I18n.t('toast.hintStart')); return false; }
      mv = levelDef.hint;
    }
    if (!mv) {
      UI.toast(FW.I18n.t('toast.hintDead'));
      setUndoGlow(state.history.length > 0);
      requestRender();
      return false;
    }
    setUndoGlow(derived().dead && state.history.length > 0);
    if (dRun) { dRun.hints++; dailySave(); }
    hint = { move: mv, start: performance.now(), until: performance.now() + 2400 + 300 };
    requestRender();
    return true;
  }
  // Подсказка с учётом площадки. На обычном сайте - без ограничений и без рекламы. На Яндексе: 3 подсказки на уровень за заход,
  // дальше «+3 за рекламу»; нет рекламы или ошибка - подсказка всё равно даётся.
  function hintGated() { return isYandex() && plat().hasRewarded(); }
  function showHint() {
    if (locked()) return;
    if (!hintGated()) { doHint(); return; }
    if (hintsLeft > 0) { if (doHint()) { hintsLeft--; updateHud(); } return; }
    if (adBusy) return;
    adBusy = true;
    plat().rewarded(function (ok) {
      adBusy = false;
      if (ok) hintsLeft = 3;
      if (!locked() && doHint() && ok) hintsLeft = Math.max(0, hintsLeft - 1);
      updateHud();
    });
  }

  function openLevels() { UI.showLevels(LM.worldOf(levelIndex)); }
  function openMainMenu() { UI.showScreen('Menu'); }
  // «назад/в меню» из игры: свой уровень возвращает в редактор, остальные режимы - в меню
  function leaveMode() { if (mode === 'custom') UI.showScreen('Editor'); else openMainMenu(); }
  function startLevel(i) { loadLevel(i); UI.hideScreens(); }

  function pause() {
    if (UI.isOpen()) return;
    UI.showPause(mode, mode === 'normal' && LM.canSkip(levelIndex));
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
      if (r.move) refuse(r.move, 'toast.otherSide'); else UI.toast(FW.I18n.t('toast.otherSide'));
      return;
    }
    doFold(r.move);
  }

  function onKey(e) {
    if (extPaused) return;
    var code = e.code, panel = UI.currentPanel();
    if (code === 'Escape') {
      e.preventDefault();
      if (UI.currentScreen()) UI.back();
      else if (panel === 'Pause') UI.hideOverlay();
      else if (!panel) pause();
      return;
    }
    // внутри чужой страницы (iframe): стрелки, пробел и PageUp/Down не должны прокручивать родителя
    if (/^(Arrow(Up|Down|Left|Right)|Space|PageUp|PageDown|Home|End)$/.test(code)) {
      var tg = e.target && e.target.tagName;
      if (tg !== 'INPUT' && tg !== 'TEXTAREA' && tg !== 'SELECT' && tg !== 'BUTTON') e.preventDefault();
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
    try { // язык площадки, если игрок сам язык не выбирал
      var pl = plat().lang();
      if (!FW.Storage.getSettings().language && (pl === 'ru' || pl === 'en') && pl !== FW.I18n.getLang()) FW.I18n.setLang(pl, false);
    } catch (e) { /* язык по умолчанию */ }
    try {
      plat().onPause(function () { setExtPause(true); });
      plat().onResume(function () { setExtPause(false); });
      if (FW.Platform) FW.Platform.onCloudMerged = function () { try { UI.setStars(stars()); var cs = UI.currentScreen(); if (cs === 'Menu' || cs === 'Outfits' || cs === 'Worlds' || cs === 'Levels') UI.showScreen(cs); } catch (e2) { /* ignore */ } };
    } catch (e3) { /* площадка не мешает игре */ }
    FW.Tutorial.init();
    FW.Audio.init();
    canvas = document.getElementById('board');
    wrap = document.getElementById('boardWrap');
    ctx = canvas.getContext('2d');

    UI.init({
      onTutorialAgain: function () { FW.Tutorial.reset(); startLevel(0); },
      onLanguage: function () { refreshTitles(); updateHud(); },
      onBack: function () { if (mode === 'normal') openLevels(); else leaveMode(); },
      currentLevel: function () { return levelIndex; },
      currentWorld: function () { return levelDef ? (levelDef.world || 0) : LM.worldOf(levelIndex); },
      onStartLevel: startLevel,
      onPlay: function () { startLevel(LM.nextPlayable()); },
      onDaily: function () { startDaily(); },
      onDailyShare: shareDailyStored,
      onWinToday: function () { UI.hideOverlay(); startDaily(); },
      onWinStart: function () { UI.hideOverlay(); startLevel(0); },
      onTrialSkip: function () { if (meta.trial) leaveTrial(meta.trial); },
      onSkip: function () { UI.hideOverlay(); if (mode === 'normal' && LM.skip(levelIndex)) loadLevel(levelIndex + 1); },
      onShare: doShare,
      onProgressReset: function () { UI.setStars(stars()); if (UI.currentScreen() === 'Menu') UI.showScreen('Menu'); },
      onPause: pause,
      onUndo: undo,
      onUiState: syncGameplay,
      onRestart: restart,
      onHint: showHint,
      onResume: function () { UI.hideOverlay(); },
      onPauseRestart: function () { UI.hideOverlay(); restart(); },
      onMenu: openMainMenu,
      onPauseMenu: function () { leaveMode(); },
      onNext: function () {
        function go() {
          UI.hideOverlay();
          if (mode === 'custom') { UI.showScreen('Editor'); return; }
          if (mode === 'normal' && lastWinInfo && lastWinInfo.trial) { leaveTrial(lastWinInfo.trial); return; }
          if (mode !== 'normal') { openMainMenu(); return; }
          if (LM.isLast(levelIndex)) openMainMenu(); else loadLevel(levelIndex + 1);
        }
        if (adBusy) return;
        if (!interstitialOk()) { go(); return; }
        adBusy = true; // полноэкранная реклама только по кнопке «Дальше» после победы; cb вызовется ровно один раз
        plat().interstitial(function () { adBusy = false; ads.wins = 0; ads.last = Date.now(); go(); });
      },
      onRetry: function () {
        UI.hideOverlay();
        ribRestart(); state = G.restart(state); moveStack = []; resetTransient(); updateHud(); requestRender();
      }
    });
    FW.Screens.init({ onEditorPlay: startCustom, onFriendPlay: startFriend });

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    UI.setLeaveHook(abandonField);
    document.addEventListener('keydown', onKey);

    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    if (window.ResizeObserver) new window.ResizeObserver(resize).observe(wrap);

    resize();
    loadLevel(LM.nextPlayable());
    UI.showScreen('Menu');
    document.addEventListener('visibilitychange', function () { if (document.hidden) flushWin(); requestRender(); syncGameplay(); });
    window.addEventListener('blur', function () { setFocus(false); });
    window.addEventListener('focus', function () { setFocus(true); });
    document.addEventListener('contextmenu', function (e) { var tg = e.target; if (!(tg && tg.tagName && /^(INPUT|TEXTAREA)$/.test(tg.tagName))) e.preventDefault(); }); // долгое нажатие и правая кнопка: ни меню, ни выделения
    window.addEventListener('pagehide', flushWin);
    window.addEventListener('hashchange', handleHash);
    try { bootPayload = plat().startPayload() || ''; } catch (e) { bootPayload = ''; }
    booting = false; // до этого begin() не трогает хеш: его разбирает handleHash
    handleHash();
    A.onStart = requestRender;
    resize();
    requestRender();
    try { plat().ready(); } catch (e) { /* ignore */ } // игрок уже может играть: единственное место; gameplay до него не шлём
    readySent = true; syncGameplay();
    FW.debug = debugApi;
    if (window.FWL) window.FWL.done(); // экран загрузки убирается из DOM
  }

  var debugApi = {
    getState: function () {
      return {
        levelIndex: levelIndex, level: levelDef.id, target: levelDef.target, folds: state.folds,
        board: FW.Board.serialize(state.board), width: state.board.w, height: state.board.h,
        lines: state.lines.slice(), solved: G.isSolved(state), busy: A.busy(),
        overlay: UI.currentPanel(), screen: UI.currentScreen(), selected: selected, mode: mode, hasRoute2: !!route2,
        metaDate: meta.date || null, walkP: walk ? walk.p : -1, walkP2: walk2 ? walk2.p : -1,
        blocked: blocked ? blocked.cells.length : 0, undoGlow: undoGlow, lastStatus: lastStatus, hasReach: !!getReach()
      };
    },
    loadLevel: function (i) { startLevel(i); },
    currentLevel: function () { return levelDef; },
    doMove: function (move) { return doFold(move); },
    currentState: function () { return state; },
    dailyRun: function () { return dRun ? { rib: dRun.rib.join(''), hints: dRun.hints, persist: dRun.persist } : null; },
    heroStatus: function (st) { return heroStatus(st); },
    passesBy: function (st) { return roadPassesBy(st); },
    view: function () { return makeView(nowMs); },
    toastEl: function () { return document.getElementById('toast'); },
    toastText: function () { var t = document.getElementById('toast'); return t ? t.textContent : ''; },
    undoButtonGlows: function () { var b = document.getElementById('btnUndo'); return !!b && b.classList.contains('tut-glow'); },
    undo: undo,
    restart: restart,
    selectLine: function (line) { selected = line; requestRender(); },
    previewMove: function (mv) { setPreview(mv || null); },
    showScreen: function (name) {
      if (name && ['Menu', 'Worlds', 'Levels', 'Settings', 'Outfits', 'Editor', 'Friend'].indexOf(name) < 0) {
        console.error('FW.debug.showScreen: неизвестный экран "' + name + '" (допустимо: Menu, Worlds, Levels, Settings, Outfits, Editor, Friend или пусто)');
        return;
      }
      UI.showScreen(name || null);
      requestRender();
    },
    resetProgress: function () { FW.Storage.reset(); UI.setStars(stars()); requestRender(); },
    startDaily: function (dateStr, opts) { return startDaily(dateStr, opts); },
    openEditor: function () { UI.showScreen('Editor'); },
    playCode: function (code) { var r = levelFromCode(code); if (!r.ok) return r.reason; startFriend(r.level, code); return 'ok'; },
    handleHash: handleHash,
    flushWin: flushWin,
    ext: function () { return { extPaused: extPaused, focused: focused, hintsLeft: hintsLeft, adBusy: adBusy, ads: ads }; },
    setSpeed: A.setSpeed
  };

  // FW.debug (боты и тесты) появляется только когда игра полностью запущена: меню/поле готово, экран загрузки снят
  // Запуск: ждём таблицу стилей (она грузится без блокировки первой отрисовки), затем площадка, затем игра.
  function whenCss(fn) {
    var link = document.getElementById('fwCss'), done = false;
    function go() { if (done) return; if (window.FWL && window.FWL.err) return; done = true; fn(); } // свой файл не пришёл: игра не стартует, остаётся «Повторить»
    if (!link || link.media === 'all' || link.media === '' || (link.sheet && link.media !== 'print')) { go(); return; }
    // ждём стили сколько нужно (media=print грузится с низким приоритетом); зависание (20 с без нового файла) и ошибку файла отслеживает экран загрузки
    link.addEventListener('load', go);
  }
  function boot() { whenCss(function () { plat().init(init); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.FW = window.FW || {});
