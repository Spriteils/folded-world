// ui.js - DOM-интерфейс: панели игры, оверлеи (пауза/победа) и экраны (меню, миры, уровни, настройки).
// Здесь же единый набор SVG-иконок (FW.Icons) и подключение темы мира к фону/CSS-переменным.
(function (FW) {
  'use strict';

  // ---------- иконки: 24 px, линия 2.5, скруглённые концы, currentColor ----------
  var ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    undo: '<path d="M9 4L4 9l5 5"/><path d="M4 9h9a6.5 6.5 0 010 13h-3"/>',
    restart: '<path d="M20 12a8 8 0 11-2.6-5.9"/><path d="M20 3.5v5h-5"/>',
    hint: '<path d="M9.5 18h5M10 21.5h4"/><path d="M12 2.5a6.5 6.5 0 00-3.7 11.8c.7.5 1.2 1.3 1.2 2.2h5c0-.9.5-1.7 1.2-2.2A6.5 6.5 0 0012 2.5z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    star: '<path d="M12 3.2l2.7 5.5 6 .9-4.4 4.2 1.1 6L12 17l-5.4 2.8 1.1-6L3.3 9.6l6-.9z"/>',
    play: '<path d="M8 5l11 7-11 7z"/>',
    worlds: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18"/>',
    settings: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    sound: '<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16.5 9a4.2 4.2 0 010 6M19 6.5a8 8 0 010 11"/>',
    vibe: '<rect x="8" y="3.5" width="8" height="17" rx="2.5"/><path d="M4 8v8M20 8v8"/>',
    menu: '<path d="M4 12l8-7 8 7"/><path d="M6 10.5V20h12v-9.5"/>'
  };
  function iconSvg(name, size) {
    var s = size ? ' width="' + size + '" height="' + size + '"' : '';
    return '<svg class="svgi svgi-' + name + '" viewBox="0 0 24 24"' + s + ' fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (ICON[name] || '') + '</svg>';
  }
  function mountIcons(root) {
    var n = (root || document).querySelectorAll('[data-icon]');
    for (var i = 0; i < n.length; i++) n[i].innerHTML = iconSvg(n[i].getAttribute('data-icon'));
  }
  FW.Icons = { names: Object.keys(ICON), svg: iconSvg, mount: mountIcons };

  var el = {}, toastTimer = null, current = null, screen = null, h = {};
  var viewWorld = 0, resetArmed = false, resetTimer = null;
  var PARENT = { Worlds: 'Menu', Levels: 'Worlds', Settings: 'Menu' };
  var SCREENS = ['Menu', 'Worlds', 'Levels', 'Settings'];

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ---------- тема мира: CSS-переменные, фон-пейзаж ----------
  function applyTheme(world) {
    var th = FW.Themes.get(world), u = th.ui, st = document.documentElement.style;
    st.setProperty('--bg1', u.bg[0]); st.setProperty('--bg2', u.bg[1]); st.setProperty('--bg3', u.bg[2]);
    st.setProperty('--bar', u.bar); st.setProperty('--barLine', u.barLine);
    st.setProperty('--accent', u.accent); st.setProperty('--accentBorder', u.accentBorder); st.setProperty('--ink', u.ink);
    st.setProperty('--tip', u.tip); st.setProperty('--tipBorder', u.tipBorder);
    st.setProperty('--card0', u.card[0]); st.setProperty('--card1', u.card[1]);
    st.setProperty('--paper', th.paper); st.setProperty('--paperThick', th.paperThick);
    document.documentElement.setAttribute('data-world', String(world));
    if (FW.Scenery) FW.Scenery.setWorld(world);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', u.bg[1]);
  }

  // ---------- рисование сценок и героя (через V1, с запасным вариантом) ----------
  function prepCanvas(cv, w, hh) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(hh * dpr));
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    return ctx;
  }
  function drawScene(cv, world, w, hh) {
    var ctx = prepCanvas(cv, w, hh), R = FW.Renderer;
    if (R && R.drawIsland2D) { R.drawIsland2D(ctx, world, w, hh); return ctx; }
    if (FW.Scenery && FW.Scenery.islet) FW.Scenery.islet(ctx, world, w / 2, hh * 0.38, Math.min(w * 0.9, hh * 1.7), 0, FW.Scenery.bgAt(world, 0.5));
    return ctx;
  }
  function drawHeroOn(ctx, cx, cy, size, mood) {
    var R = FW.Renderer;
    if (R && R.drawHero) { R.drawHero(ctx, cx, cy, size, mood); return; }
    var r = size * 0.32;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(cx + r * 0.2, cy + r * 1.05, r * 0.9, r * 0.3, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.15, r * 0.2, 0, 6.2832); ctx.arc(cx + r * 0.35, cy - r * 0.15, r * 0.2, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#3b2a14'; ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.12, r * 0.09, 0, 6.2832); ctx.arc(cx + r * 0.35, cy - r * 0.12, r * 0.09, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  function init(handlers) {
    h = handlers;
    var ids = ['btnBack', 'btnPause', 'btnUndo', 'btnRestart', 'btnHint', 'worldName', 'levelName', 'stars',
      'tip', 'toast', 'counter', 'overlay', 'panelPause', 'panelWin', 'btnResume',
      'btnPauseRestart', 'btnPauseMenu', 'winStars', 'winText', 'winMsg', 'btnNext', 'btnNextLbl', 'btnRetry', 'btnWinMenu', 'winHero',
      'screenMenu', 'screenWorlds', 'screenLevels', 'screenSettings', 'btnPlay', 'btnWorlds', 'btnSettings', 'playSub',
      'menuWrap', 'menuIslandBox', 'menuIsland', 'worldSwitch',
      'btnWorldsBack', 'worldList', 'btnLevelsBack', 'btnWorldPrev', 'btnWorldNext', 'worldSwitchName',
      'levelGrid', 'levelsNote', 'btnSettingsBack', 'rngMusic', 'rngSfx', 'outMusic', 'outSfx', 'btnVibration', 'btnLang',
      'btnResetProgress', 'btnTutorial', 'settingsArt', 'settingsIsland'];
    for (var i = 0; i < ids.length; i++) el[ids[i]] = $(ids[i]);
    mountIcons(document);
    if (FW.Scenery) FW.Scenery.init($('bgCanvas'));
    FW.Storage.onExternalChange = function () { if (screen === 'Worlds') renderWorlds(); else if (screen === 'Levels') renderLevels(); };
    el.btnBack.onclick = h.onBack;
    el.btnPause.onclick = h.onPause;
    el.btnUndo.onclick = h.onUndo;
    el.btnRestart.onclick = h.onRestart;
    el.btnHint.onclick = h.onHint;
    el.btnResume.onclick = h.onResume;
    el.btnPauseRestart.onclick = h.onPauseRestart;
    el.btnPauseMenu.onclick = h.onMenu;
    el.btnNext.onclick = h.onNext;
    el.btnRetry.onclick = h.onRetry;
    el.btnWinMenu.onclick = h.onMenu;

    el.btnPlay.onclick = h.onPlay;
    el.btnWorlds.onclick = function () { showScreen('Worlds'); };
    el.btnSettings.onclick = function () { showScreen('Settings'); };
    el.btnWorldsBack.onclick = back;
    el.btnLevelsBack.onclick = back;
    el.btnSettingsBack.onclick = back;
    el.btnWorldPrev.onclick = function () { stepWorld(-1); };
    el.btnWorldNext.onclick = function () { stepWorld(1); };

    el.rngMusic.oninput = function () { FW.Storage.setSettings({ music: el.rngMusic.value / 100 }); FW.Audio.refresh(); paintRanges(); };
    el.rngSfx.oninput = function () { FW.Storage.setSettings({ sfx: el.rngSfx.value / 100 }); FW.Audio.refresh(); paintRanges(); };
    el.btnTutorial.onclick = function () { if (h.onTutorialAgain) h.onTutorialAgain(); };
    el.btnLang.onclick = function (e) {
      var t = e && e.target && e.target.closest ? e.target.closest('[data-lang]') : null;
      FW.I18n.setLang(t ? t.getAttribute('data-lang') : (FW.I18n.getLang() === 'ru' ? 'en' : 'ru'));
    };
    FW.I18n.onChange(refreshLanguage);
    el.btnVibration.onclick = function () {
      FW.Storage.setSettings({ vibration: !FW.Storage.getSettings().vibration });
      renderSettings();
      vibrate(30);
    };
    el.btnResetProgress.onclick = function () {
      if (!resetArmed) {
        resetArmed = true;
        el.btnResetProgress.textContent = FW.I18n.t('settings.resetConfirm');
        resetTimer = setTimeout(disarmReset, 3000);
        return;
      }
      disarmReset();
      FW.Storage.reset();
      if (h.onProgressReset) h.onProgressReset();
      toast(FW.I18n.t('settings.resetDone'));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
  }

  function onResize() {
    if (screen === 'Menu') layoutMenu();
    else if (screen === 'Worlds') renderWorlds();
    else if (screen === 'Levels') renderLevels();
    else if (screen === 'Settings') layoutSettingsArt();
  }

  // смена языка: перерисовать динамические строки открытых экранов
  function refreshLanguage() {
    disarmReset();
    el.toast.textContent = ''; el.toast.className = '';
    if (lastWin) fillWinText(lastWin);
    renderSettings();
    renderPlaySub();
    if (screen === 'Worlds') renderWorlds();
    if (screen === 'Levels') renderLevels();
    if (h.onLanguage) h.onLanguage();
  }

  function disarmReset() {
    resetArmed = false;
    if (resetTimer) { clearTimeout(resetTimer); resetTimer = null; }
    if (el.btnResetProgress) el.btnResetProgress.textContent = FW.I18n.t('settings.reset');
  }

  function vibrate(ms) {
    try {
      if (FW.Storage.getSettings().vibration && navigator.vibrate &&
          (navigator.userActivation ? navigator.userActivation.hasBeenActive : true)) navigator.vibrate(ms);
    } catch (e) { /* ignore */ }
  }

  // ---------- шапка и нижняя панель игры ----------
  function setLevel(world, n) {
    el.worldName.textContent = world;
    el.levelName.textContent = FW.I18n.t('hud.level', { n: n });
  }

  // лучший сохранённый результат: закрашенные звёзды, остальные - контурные
  var prevStars = -1;
  function setStars(n, animate) {
    var s = el.stars.children, grew = animate && n > prevStars;
    for (var i = 0; i < s.length; i++) {
      s[i].className = i < n ? (grew && i >= prevStars ? 'star on bump' : 'star on') : 'star';
    }
    prevStars = n;
  }

  function setCounter(folds, target) {
    el.counter.textContent = FW.I18n.t('hud.counter', { n: folds, m: target });
  }

  function setUndoDim(dim) {
    el.btnUndo.className = dim ? 'action-btn dim' : 'action-btn';
  }

  function showTip(text) {
    if (text) { el.tip.textContent = text; el.tip.className = ''; }
    else { el.tip.textContent = ''; el.tip.className = 'hidden'; }
  }

  function toast(text) {
    el.toast.textContent = text;
    el.toast.className = 'show';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.className = ''; }, 2200);
  }

  // ---------- оверлеи (пауза, победа) ----------
  function showPanel(name) {
    el.panelPause.className = 'panel hidden';
    el.panelWin.className = 'panel hidden';
    document.body.classList.remove('win-open');
    document.documentElement.style.removeProperty('--winH');
    if (name) {
      el['panel' + name].className = 'panel';
      el.overlay.className = name === 'Win' ? 'win' : '';
      if (name === 'Win') {
        // карточка внизу; поле сжимается в оставшееся сверху место, чтобы маршрут остался виден
        document.body.classList.add('win-open');
        document.documentElement.style.setProperty('--winH', (el.panelWin.offsetHeight + 62) + 'px');
      }
    } else {
      el.overlay.className = 'hidden';
    }
    current = name;
  }

  function showPause() { showPanel('Pause'); }
  function hideOverlay() { showPanel(null); }
  function isOpen() { return current !== null || screen !== null; }
  function currentPanel() { return current; }
  function currentScreen() { return screen; }

  // d: { stars, folds, target, last, allDone }
  var lastWin = null;
  function fillWinText(d) {
    el.winText.textContent = FW.I18n.t('win.folds', { n: d.folds, m: d.target });
    if (d.last) {
      el.winMsg.textContent = d.allDone ? FW.I18n.t('win.allDone') : FW.I18n.t('win.last');
      el.winMsg.className = '';
      el.btnNextLbl.textContent = FW.I18n.t('win.menu');
    } else {
      el.winMsg.className = 'hidden';
      el.btnNextLbl.textContent = FW.I18n.t('win.next');
    }
  }

  function showWin(d) {
    var s = el.winStars.children;
    for (var i = 0; i < s.length; i++) s[i].className = i < d.stars ? 'star on' : 'star';
    lastWin = d;
    fillWinText(d);
    showPanel('Win');
    var cv = el.winHero, ctx = prepCanvas(cv, 120, 100);
    drawHeroOn(ctx, 60, 58, 84, 'happy');
  }

  // ---------- экраны ----------
  function screenWorld(name) {
    var LM = FW.LevelManager;
    if (name === 'Levels') return viewWorld;
    if (name === 'Menu') return LM.worldOf(LM.nextPlayable());
    return LM.worldOf(h.currentLevel());
  }

  function showScreen(name) {
    if (name) hideOverlay();
    for (var i = 0; i < SCREENS.length; i++) {
      el['screen' + SCREENS[i]].className = 'screen' + (SCREENS[i] === name ? '' : ' hidden');
    }
    screen = name || null;
    document.body.classList.toggle('screen-open', !!screen);
    disarmReset();
    applyTheme(name ? screenWorld(name) : FW.LevelManager.worldOf(h.currentLevel()));
    if (name === 'Menu') { renderPlaySub(); layoutMenu(); playAssemble(); }
    else if (name === 'Worlds') renderWorlds();
    else if (name === 'Levels') renderLevels();
    else if (name === 'Settings') { renderSettings(); layoutSettingsArt(); }
  }

  function hideScreens() { showScreen(null); }

  // шаг назад по экранам; true, если что-то закрыли
  function back() {
    if (screen && PARENT[screen]) { showScreen(PARENT[screen]); return true; }
    return false;
  }

  // ---------- меню ----------
  function renderPlaySub() {
    if (el.playSub) el.playSub.textContent = FW.I18n.t('hud.level', { n: FW.LevelManager.nextPlayable() + 1 });
  }

  function playAssemble() {
    var w = el.menuWrap;
    w.classList.remove('assemble');
    void w.offsetWidth; // перезапуск короткой CSS-анимации сборки (до 600 мс)
    w.classList.add('assemble');
  }

  function layoutMenu() {
    var box = el.menuIslandBox, bw = box.clientWidth, bh = box.clientHeight;
    if (bw < 20 || bh < 20) return;
    var wide = window.innerWidth >= 900;
    var w = Math.round(wide ? bw * 0.96 : Math.min(bw, window.innerWidth * 0.8));
    var hh = Math.round(Math.min(bh, w * 0.86));
    var cv = el.menuIsland;
    cv.style.width = w + 'px'; cv.style.height = hh + 'px';
    var world = screenWorld('Menu');
    var ctx = drawScene(cv, world, w, hh);
    var sp = FW.Renderer && FW.Renderer.islandHeroSpot ? FW.Renderer.islandHeroSpot(w, hh) : { x: w * 0.5, y: hh * 0.46, size: Math.min(hh * 0.42, w * 0.3) };
    drawHeroOn(ctx, sp.x, sp.y, sp.size, 'idle');
  }

  // ---------- миры ----------
  function renderWorlds() {
    var LM = FW.LevelManager, t = FW.I18n.t, cards = [];
    el.worldList.innerHTML = '';
    for (var w = 0; w < LM.worldCount(); w++) {
      (function (w) {
        var has = LM.worldHasLevels(w), open = LM.isWorldUnlocked(w);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'world-card world-' + w + (open ? '' : ' locked');
        var th = FW.Themes.get(w), st = LM.worldStars(w), mx = Math.max(1, LM.worldMaxStars(w));
        b.style.background = 'linear-gradient(100deg, ' + th.ui.card[0] + ' 0%, ' + th.ui.card[0] + ' 38%, ' + th.ui.card[1] + ' 100%)';
        b.style.color = th.ui.ink;
        var info;
        if (!has) info = '<span class="wc-note">' + t('worlds.soon') + '</span>';
        else if (!open) info = '<span class="wc-note">' + iconSvg('lock', 20) + '<span>' + t('worlds.after', { w: LM.worldNameById(w - 1) }) + '</span></span>';
        else info = '<span class="wc-prog"><span class="wc-bar"><i style="width:' + Math.round(100 * st / mx) + '%"></i></span><span class="wc-num">' + iconSvg('star', 16) + st + ' / ' + mx + '</span></span>';
        b.innerHTML = '<span class="wc-text"><span class="wc-name"></span>' + info + '</span><canvas class="wc-scene"></canvas>';
        b.querySelector('.wc-name').textContent = LM.worldNameById(w);
        b.disabled = !open;
        b.onclick = function () { viewWorld = w; showScreen('Levels'); };
        el.worldList.appendChild(b);
        cards.push({ w: w, cv: b.querySelector('canvas') });
      })(w);
    }
    for (var i = 0; i < cards.length; i++) {
      var cv = cards[i].cv, cw = cv.clientWidth, ch = cv.clientHeight;
      if (cw > 0 && ch > 0) drawScene(cv, cards[i].w, cw, ch);
    }
  }

  function stepWorld(d) {
    var n = viewWorld + d;
    if (n < 0 || n >= FW.LevelManager.worldCount()) return;
    viewWorld = n;
    applyTheme(viewWorld);
    renderLevels();
  }

  // ---------- уровни: бумажная тропинка-змейка ----------
  function starsRow(n) {
    var s = '';
    for (var k = 0; k < 3; k++) s += '<span class="mstar' + (k < n ? ' on' : '') + '">' + iconSvg('star', 14) + '</span>';
    return s;
  }

  function smoothPath(pts) {
    var d = 'M' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + (p1.x + (p2.x - p0.x) / 6).toFixed(1) + ' ' + (p1.y + (p2.y - p0.y) / 6).toFixed(1) + ' ' +
        (p2.x - (p3.x - p1.x) / 6).toFixed(1) + ' ' + (p2.y - (p3.y - p1.y) / 6).toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
    }
    return d;
  }

  function renderLevels() {
    var LM = FW.LevelManager, w = viewWorld, th = FW.Themes.get(w);
    var list = LM.levelsOfWorld(w), open = LM.isWorldUnlocked(w);
    el.worldSwitchName.textContent = LM.worldNameById(w);
    el.btnWorldPrev.disabled = w <= 0;
    el.btnWorldNext.disabled = w >= LM.worldCount() - 1;
    el.levelGrid.innerHTML = '';
    el.levelsNote.className = 'note hidden';
    if (!list.length) { el.levelsNote.textContent = FW.I18n.t('worlds.soon'); el.levelsNote.className = 'note'; return; }
    if (!open) {
      el.levelsNote.innerHTML = iconSvg('lock', 20) + '<span></span>';
      el.levelsNote.lastChild.textContent = FW.I18n.t('worlds.after', { w: LM.worldNameById(w - 1) });
      el.levelsNote.className = 'note';
    }
    var body = el.screenLevels.querySelector('.screen-body');
    var W = el.levelGrid.clientWidth || 320, n = list.length;
    var cols = (n <= 6 && W < 560) ? 2 : 3, rows = Math.ceil(n / cols);
    var padTop = 50, botPad = 56, availH = body.clientHeight - el.worldSwitch.offsetHeight - 36 - (open ? 0 : 50);
    // змейка заполняет высоту экрана: шаг строк подбирается по месту (124..200 px), при нехватке места - прокрутка
    var y0 = 102, tail = 80, rr = Math.max(1, rows - 1);
    var H = Math.round(clamp(availH, y0 + rr * 124 + tail, y0 + rr * 220 + tail));
    var sp = (H - tail - y0) / rr;
    var xs = cols === 2 ? [0.27, 0.73] : [0.17, 0.5, 0.83];
    el.levelGrid.style.height = H + 'px';
    el.levelGrid.style.setProperty('--lvPaper', th.paper);
    el.levelGrid.style.setProperty('--lvEdge', th.paperThick);
    el.levelGrid.style.setProperty('--lvLocked', FW.Scenery ? FW.Scenery.mix(th.paper, th.paperThick, 0.35) : th.paperThick);
    var nodes = [], i, pts = [];
    var cur = LM.nextPlayable(), curInWorld = list.indexOf(cur) >= 0 && open;
    for (i = 0; i < n; i++) {
      var r = Math.floor(i / cols), k = i % cols;
      if (r % 2 === 1) k = cols - 1 - (i % cols);
      nodes.push({ x: Math.round(xs[k] * W), y: Math.round(y0 + r * sp), idx: list[i], r: r });
    }
    // финиш тропы: золотая звезда после последнего уровня (в сторону движения строки, иначе ниже)
    var lastN = nodes[n - 1], fdir = lastN.r % 2 === 0 ? 1 : -1;
    var fin = { x: lastN.x + fdir * W * 0.26, y: lastN.y };
    if (fin.x < 36 || fin.x > W - 36) fin = { x: lastN.x, y: lastN.y + 72 };
    for (i = 0; i < n; i++) {
      pts.push({ x: nodes[i].x, y: nodes[i].y });
      if (i < n - 1) {
        var a = nodes[i], b = nodes[i + 1];
        if (a.r === b.r) pts.push({ x: (a.x + b.x) / 2, y: a.y + (i % 2 ? -1 : 1) * sp * 0.13 });
        else {
          var dir = a.x < W / 2 ? -1 : 1, bul = Math.min(W * 0.11, dir < 0 ? a.x - 20 : W - a.x - 20);
          pts.push({ x: a.x + dir * bul, y: (a.y + b.y) / 2 });
        }
      }
    }
    pts.push(fin);
    var svg = '';
    if (pts.length > 1) {
      var d = smoothPath(pts);
      svg = '<svg class="lv-path" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' +
        '<path d="' + d + '" fill="none" stroke="rgba(0,0,0,0.16)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" transform="translate(3 4)"/>' +
        '<path d="' + d + '" fill="none" stroke="' + th.paperThick + '" stroke-width="32" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + th.paper + '" stroke-width="25" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + th.paperThick + '" stroke-opacity="0.55" stroke-width="2.5" stroke-dasharray="1 9" stroke-linecap="round"/></svg>';
    }
    el.levelGrid.innerHTML = svg;
    var curNode = null;
    var fe = document.createElement('div');
    fe.className = 'lv-finish';
    fe.style.left = Math.round(fin.x) + 'px'; fe.style.top = Math.round(fin.y) + 'px';
    fe.innerHTML = iconSvg('star', 24);
    el.levelGrid.appendChild(fe);
    nodes.forEach(function (nd) {
      var idx = nd.idx, unlocked = LM.isLevelUnlocked(idx), st = LM.getStars(idx), isCur = curInWorld && idx === cur;
      var wrap = document.createElement('div');
      wrap.className = 'lv-node' + (isCur ? ' current' : '');
      wrap.style.left = nd.x + 'px'; wrap.style.top = nd.y + 'px';
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'level-btn' + (unlocked ? '' : ' locked') + (isCur ? ' current' : '') + (unlocked && st > 0 ? ' done' : '');
      b.disabled = !unlocked;
      b.setAttribute('aria-label', FW.I18n.t('hud.level', { n: idx + 1 }));
      b.innerHTML = '<span class="num">' + (idx + 1) + '</span>' + (unlocked ? '' : '<span class="lk">' + iconSvg('lock', 14) + '</span>');
      b.onclick = function () { h.onStartLevel(idx); };
      wrap.appendChild(b);
      if (unlocked) { var m = document.createElement('span'); m.className = 'mini'; m.innerHTML = starsRow(st); wrap.appendChild(m); }
      if (isCur) {
        var hc = document.createElement('canvas'); hc.className = 'lv-hero';
        wrap.appendChild(hc);
        drawHeroOn(prepCanvas(hc, 64, 64), 32, 36, 52, 'idle');
        curNode = wrap;
      }
      el.levelGrid.appendChild(wrap);
    });
    // текущий уровень должен быть виден при открытии
    if (curNode) body.scrollTop = Math.max(0, curNode.offsetTop + el.levelGrid.offsetTop - body.clientHeight / 2);
    else body.scrollTop = 0;
  }

  function showLevels(world) {
    viewWorld = Math.max(0, Math.min(FW.LevelManager.worldCount() - 1, world | 0));
    showScreen('Levels');
  }

  // ---------- настройки ----------
  function paintRanges() {
    var r = [el.rngMusic, el.rngSfx], o = [el.outMusic, el.outSfx];
    for (var i = 0; i < r.length; i++) {
      r[i].style.setProperty('--v', r[i].value + '%');
      o[i].textContent = r[i].value + '%';
    }
  }

  // остров с героем между настройками и кнопкой сброса (только если есть место)
  function layoutSettingsArt() {
    var box = el.settingsArt, cv = el.settingsIsland, bw = box.clientWidth, bh = box.clientHeight;
    if (bw < 40 || bh < 80) { cv.style.display = 'none'; return; }
    var w = Math.round(Math.min(bw, bh * 1.55)), hh = Math.round(Math.min(bh, w * 0.7));
    cv.style.display = 'block'; cv.style.width = w + 'px'; cv.style.height = hh + 'px';
    var ctx = drawScene(cv, screenWorld('Settings'), w, hh);
    var sp = FW.Renderer && FW.Renderer.islandHeroSpot ? FW.Renderer.islandHeroSpot(w, hh) : { x: w * 0.5, y: hh * 0.46, size: hh * 0.4 };
    drawHeroOn(ctx, sp.x, sp.y, sp.size, 'idle');
  }

  function renderSettings() {
    var s = FW.Storage.getSettings(), lang = FW.I18n.getLang();
    el.rngMusic.value = Math.round(s.music * 100);
    el.rngSfx.value = Math.round(s.sfx * 100);
    paintRanges();
    el.btnVibration.className = 'switch' + (s.vibration ? ' on' : '');
    el.btnVibration.setAttribute('aria-checked', s.vibration ? 'true' : 'false');
    var seg = el.btnLang.querySelectorAll('[data-lang]');
    for (var i = 0; i < seg.length; i++) {
      var on = seg[i].getAttribute('data-lang') === lang;
      seg[i].className = on ? 'on' : '';
      seg[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  FW.UI = {
    init: init, setLevel: setLevel, setStars: setStars, setCounter: setCounter, setUndoDim: setUndoDim,
    showTip: showTip, toast: toast, showPause: showPause, showWin: showWin,
    showScreen: showScreen, hideScreens: hideScreens, showLevels: showLevels, back: back, vibrate: vibrate,
    hideOverlay: hideOverlay, isOpen: isOpen, currentPanel: currentPanel, currentScreen: currentScreen,
    applyTheme: applyTheme
  };
})(window.FW = window.FW || {});
