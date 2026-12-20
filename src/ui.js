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
    menu: '<path d="M4 12l8-7 8 7"/><path d="M6 10.5V20h12v-9.5"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
    outfits: '<path d="M9 4l3 2 3-2 5 4-2.5 3L16 10v10H8V10l-1.5 1L4 8z"/>',
    editor: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
    daily: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    skip: '<path d="M4 5l8 7-8 7"/><path d="M13 5l8 7-8 7"/>',
    crown: '<path d="M3 19l-1-11 5.5 4L12 4l4.5 8L22 8l-1 11z"/><path d="M4 22h16"/>',
    video: '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5l6-3.5v10l-6-3.5z"/>',
    flame: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9z"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>'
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
  var PARENT = { Worlds: 'Menu', Levels: 'Worlds', Settings: 'Menu' }, HOOKS = {};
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
  function drawHeroOn(ctx, cx, cy, size, mood, outfit, kind) {
    var R = FW.Renderer;
    if (outfit === undefined) outfit = FW.Outfits ? FW.Outfits.current() : null;
    if (R && R.drawHero) { R.drawHero(ctx, cx, cy, size, mood, outfit, kind); return; }
    var r = size * 0.32;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(cx + r * 0.2, cy + r * 1.05, r * 0.9, r * 0.3, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.15, r * 0.2, 0, 6.2832); ctx.arc(cx + r * 0.35, cy - r * 0.15, r * 0.2, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#3b2a14'; ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.12, r * 0.09, 0, 6.2832); ctx.arc(cx + r * 0.35, cy - r * 0.12, r * 0.09, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  // границы героя относительно центра тела: из Renderer.heroBounds, а без неё - запас 25% сверху (колпак, корона, звезда)
  function heroSpan(size, outfit, kind) {
    var R = FW.Renderer;
    if (R && R.heroBounds) {
      try {
        var b = R.heroBounds(size, outfit, kind);
        if (b && isFinite(b.top) && isFinite(b.bottom)) return { top: -Math.abs(b.top), bottom: Math.abs(b.bottom), left: isFinite(b.left) ? -Math.abs(b.left) : -size * 0.65, right: isFinite(b.right) ? Math.abs(b.right) : size * 0.65 };
      } catch (e) { /* запасной вариант */ }
    }
    return { top: -size * 0.5 * 1.25, bottom: size * 0.5, left: -size * 0.65, right: size * 0.65 };
  }
  function curOutfit(outfit) { return outfit === undefined ? (FW.Outfits ? FW.Outfits.current() : null) : outfit; }
  // герой целиком (с нарядом) по центру области [areaTop, areaTop + areaH]; при нехватке места уменьшается
  function drawHeroFit(ctx, cx, areaTop, areaH, size, mood, outfit, kind) {
    outfit = curOutfit(outfit);
    var b = heroSpan(size, outfit, kind), span = b.bottom - b.top, wid = b.right - b.left, k = 1;
    if (span > areaH - 2) k = (areaH - 2) / span;
    if (wid * k > cx * 2 - 2) k = (cx * 2 - 2) / wid; // по ширине: холст центрирован на cx
    if (k < 1) { size *= k; b = heroSpan(size, outfit, kind); }
    drawHeroOn(ctx, cx - (b.left + b.right) / 2, areaTop + areaH / 2 - (b.top + b.bottom) / 2, size, mood, outfit, kind);
  }
  // герой на заданной точке (остров): сверху должен остаться зазор, иначе уменьшаем
  function drawHeroSafe(ctx, x, y, size, mood, outfit, kind) {
    outfit = curOutfit(outfit);
    var b = heroSpan(size, outfit, kind);
    if (y + b.top < 2) { size = size * Math.max(0.3, (y - 2) / -b.top); }
    drawHeroOn(ctx, x, y, size, mood, outfit, kind);
  }

  function init(handlers) {
    h = handlers;
    var ids = ['btnBack', 'btnPause', 'btnUndo', 'btnRestart', 'btnHint', 'worldName', 'levelName', 'stars', 'starsBox', 'starsCap',
      'tip', 'toast', 'counter', 'overlay', 'panelPause', 'panelWin', 'btnResume',
      'btnPauseRestart', 'btnPauseMenu', 'btnPauseMenuLbl', 'btnPauseMenuIco', 'btnShare', 'btnNextIco', 'btnWinMenuLbl', 'btnDaily', 'dailySub', 'dailyMark', 'dailyCard', 'dailyTitle', 'dailyRibbon', 'btnDailyShare', 'winDaily', 'winDailyN', 'winLegend', 'winStreak', 'trialRow', 'btnTrialSkip', 'winTitle', 'winDailyLine', 'winTomorrow', 'winRibbon', 'btnWinToday', 'btnWinStart', 'btnPauseSkip', 'menuBtns', 'btnOutfits', 'btnEditor', 'shareModal', 'shareText', 'btnShareClose', 'winStars', 'winText', 'winMsg', 'btnNext', 'btnNextLbl', 'btnRetry', 'btnWinMenu', 'winHero',
      'screenMenu', 'screenWorlds', 'screenLevels', 'screenSettings', 'btnPlay', 'btnWorlds', 'btnSettings', 'playSub',
      'menuWrap', 'menuIslandBox', 'menuIsland', 'menuHero', 'worldSwitch',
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
    el.btnPauseMenu.onclick = h.onPauseMenu;
    el.btnNext.onclick = function () { if (winMode === 'daily') h.onShare(); else h.onNext(); };
    el.btnShare.onclick = h.onShare;
    el.btnShareClose.onclick = hideShareField;
    el.btnDaily.onclick = h.onDaily;
    el.btnDailyShare.onclick = h.onDailyShare;
    el.btnWinToday.onclick = h.onWinToday;
    el.btnWinStart.onclick = h.onWinStart;
    el.btnTrialSkip.onclick = h.onTrialSkip;
    el.btnPauseSkip.onclick = h.onSkip;
    el.btnOutfits.onclick = function () { showScreen('Outfits'); };
    el.btnEditor.onclick = function () { showScreen('Editor'); };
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
    else if (screen && HOOKS[screen] && HOOKS[screen].layout) HOOKS[screen].layout();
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
    if (screen === 'Menu') renderDaily();
    if (screen && HOOKS[screen]) (HOOKS[screen].refresh || HOOKS[screen].show)();
    if (current === 'Pause') showPause(pauseMode);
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
  // a - верхняя строка (мир или режим), b - нижняя (уровень или дата); showStars - показывать ли сохранённые звёзды
  function setTitles(a, b, showStars) {
    el.worldName.textContent = a;
    el.levelName.textContent = b;
    el.starsBox.className = showStars === false ? 'hidden' : '';
  }
  function setLevel(world, n) { setTitles(world, FW.I18n.t('hud.level', { n: n }), true); }

  // лучший сохранённый результат: закрашенные звёзды, остальные - контурные
  var prevStars = -1;
  function setStars(n, animate) {
    var s = el.stars.children, grew = animate && n > prevStars;
    for (var i = 0; i < s.length; i++) {
      s[i].className = i < n ? (grew && i >= prevStars ? 'star on bump' : 'star on') : 'star';
    }
    prevStars = n;
    el.starsCap.className = n > 0 ? '' : 'hidden'; // подпись «Рекорд» только если рекорд есть
  }

  function setCounter(folds, target) {
    el.counter.textContent = FW.I18n.t('hud.counter', { n: folds, m: target });
  }

  function setUndoDim(dim) {
    el.btnUndo.className = dim ? 'action-btn dim' : 'action-btn';
  }

  // кнопка подсказки: plain - как всегда (обычный сайт); count - «Подсказка · N»; ad - «+3 за рекламу» со значком видео
  function setHint(kind, n) {
    var b = el.btnHint, lbl = b.querySelector('.lbl'), ico = b.querySelector('.ico'), t = FW.I18n.t;
    if (kind === 'ad') { lbl.removeAttribute('data-i18n'); lbl.innerHTML = '<span class="l1"></span><small class="l2"></small>'; lbl.firstChild.textContent = t('hud.hintAd'); lbl.lastChild.textContent = t('hud.hintAdSub'); ico.innerHTML = iconSvg('hint') + iconSvg('video'); b.setAttribute('aria-label', t('hud.hintAdAria')); }
    else if (kind === 'count') { lbl.removeAttribute('data-i18n'); lbl.textContent = t('hud.hintN', { n: n }); ico.innerHTML = iconSvg('hint'); b.removeAttribute('aria-label'); }
    else { lbl.setAttribute('data-i18n', 'hud.hint'); lbl.textContent = t('hud.hint'); ico.innerHTML = iconSvg('hint'); b.removeAttribute('aria-label'); }
    b.classList.toggle('ad', kind === 'ad');
  }
  function setTrial(kind) {
    el.trialRow.classList.toggle('hidden', !kind);
    if (kind) el.btnTrialSkip.textContent = FW.I18n.t(kind === 'level' ? 'trial.skipLevel' : 'trial.skipDaily');
  }
  function showTip(text) {
    if (text) { el.tip.textContent = text; el.tip.className = ''; }
    else { el.tip.textContent = ''; el.tip.className = 'hidden'; }
  }

  function hideToast() {
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    el.toast.className = ''; el.toast.textContent = '';
  }

  function toast(text, ms) {
    el.toast.textContent = text;
    el.toast.className = 'show';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.className = ''; }, ms || 2200);
  }

  // ---------- оверлеи (пауза, победа) ----------
  var leaveHook = null; // main.js: уход с поля (запись победы, гашение анимаций)
  function uiState() { try { if (h && h.onUiState) h.onUiState(); } catch (e) { /* ignore */ } } // главный цикл узнаёт, что открыли/закрыли окно или экран
  function showPanel(name) {
    if (name && screen !== null) return; // поверх экрана панели не открываем
    el.panelPause.className = 'panel hidden';
    el.panelWin.className = 'panel hidden';
    document.body.classList.remove('win-open');
    document.documentElement.style.removeProperty('--winH');
    if (name) {
      hideToast();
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
    uiState();
  }

  // mode: 'normal' | 'daily' | 'custom' | 'friend' - от него зависят подписи и куда ведёт «в меню»
  function showPause(mode, canSkip) {
    el.btnPauseSkip.classList.toggle('hidden', !canSkip);
    var toEditor = mode === 'custom';
    el.btnPauseMenuLbl.textContent = FW.I18n.t(toEditor ? 'pause.toEditor' : 'pause.menu');
    el.btnPauseMenuIco.innerHTML = iconSvg(toEditor ? 'editor' : 'menu');
    pauseMode = mode || 'normal';
    showPanel('Pause');
  }
  function hideOverlay() { showPanel(null); }
  function isOpen() { return current !== null || screen !== null || !el.shareModal.classList.contains('hidden'); }
  function currentPanel() { return current; }
  function currentScreen() { return screen; }

  // d: { stars, folds, target, mode, last, allDone, outfits: [названия], streak, dailyDone }
  var lastWin = null, winMode = 'normal', pauseMode = 'normal';
  // окно победы загадки дня: «Идеально!»/«Решено!», номер, лента крупно, итог словами, серия словами; d.daily = { n, rib, folds, target, hints, streak, date, other, replay, newcomer, legend }
  function undoneCount(rib) { var u = 0, i; rib = String(rib || ''); for (i = 0; i < rib.length; i++) if (rib.charAt(i) === 'u') u++; return u; }
  function fillDailyWin(d) {
    var t = FW.I18n.t, x = d.daily, lines = [];
    el.winDaily.classList.remove('hidden');
    el.winStars.classList.add('hidden'); el.winText.classList.add('hidden');
    var perfect = FW.Share.isPerfect(x);
    el.winTitle.removeAttribute('data-i18n');
    if (perfect) { el.winTitle.innerHTML = '<span class="wt-crown" role="img" aria-label="' + t('win.crown') + '">' + iconSvg('crown', 28) + '</span>'; el.winTitle.appendChild(document.createTextNode(t('win.perfect'))); }
    else el.winTitle.textContent = t('win.solved');
    el.winDailyN.textContent = t('daily.title', { n: x.n });
    el.winRibbon.innerHTML = ribbonHtml(x.rib, perfect ? 'crown' : true);
    el.winLegend.classList.toggle('hidden', !x.legend);
    el.winLegend.innerHTML = x.legend ? '<span class="lg"><span class="ribbon small">' + ribbonHtml('k', false) + '</span>' + t('win.legend.k') + '</span><span class="lg"><span class="ribbon small">' + ribbonHtml('u', false) + '</span>' + t('win.legend.u') + '</span>' : '';
    el.winDailyLine.textContent = FW.Share.statsLine(x);
    var showStreak = !x.other && !x.newcomer && x.streak > 0;
    el.winStreak.classList.toggle('hidden', !showStreak);
    el.winStreak.innerHTML = showStreak ? '<span class="dc-fire">' + iconSvg('flame', 16) + t('win.streakDays', { n: x.streak }) + '</span>' : '';
    var hasStreak = false; // «серия не меняется» - только если серия есть
    try { hasStreak = FW.Daily.view(FW.Storage.getDaily(), FW.Daily.todayString()).streak > 0; } catch (e) { hasStreak = false; }
    // чужая дата: есть серия - «серия не меняется»; серии нет (гость, новичок) - просто «Это загадка за дд.мм»
    el.winTomorrow.textContent = !x.other ? t('daily.newTomorrow') : (hasStreak && !x.newcomer ? t('daily.otherNote') : t('daily.guestNote', { d: FW.Daily.short(x.date) }));
    el.winTomorrow.classList.remove('hidden');
    if (x.replay) lines.push(t('daily.firstTry'));
    return lines;
  }
  // порядок и число кнопок окна: не больше четырёх; главная - оранжевая и первая
  function layoutWinButtons(x, trial) {
    var row = el.btnRetry.parentNode, P = el.panelWin, all = [el.btnNext, el.winTomorrow, el.btnWinToday, el.btnWinStart], i;
    var order = all, show = { btnNext: true, btnWinToday: false, btnWinStart: false }, rowShow = { retry: true, share: true, menu: true }, primary = el.btnNext;
    if (x && !x.other && !x.newcomer) { show.btnNext = true; rowShow.share = false; }
    else if (x && !x.newcomer) { primary = el.btnWinToday; show.btnNext = false; show.btnWinToday = true; order = [el.btnWinToday, el.winTomorrow, el.btnNext, el.btnWinStart]; }
    else if (x && x.other) { primary = el.btnWinStart; show.btnNext = false; show.btnWinStart = true; show.btnWinToday = true; rowShow.retry = false; order = [el.btnWinStart, el.btnWinToday, el.winTomorrow, el.btnNext]; }
    else if (x) { primary = el.btnWinStart; show.btnNext = false; show.btnWinStart = true; order = [el.btnWinStart, el.winTomorrow, el.btnNext, el.btnWinToday]; }
    for (i = 0; i < order.length; i++) P.insertBefore(order[i], row);
    el.btnNext.classList.toggle('hidden', !show.btnNext); el.btnWinToday.classList.toggle('hidden', !show.btnWinToday); el.btnWinStart.classList.toggle('hidden', !show.btnWinStart);
    el.btnNext.classList.toggle('primary', primary === el.btnNext);
    el.btnWinToday.classList.toggle('primary', primary === el.btnWinToday);
    el.btnWinStart.classList.toggle('primary', primary === el.btnWinStart);
    el.btnRetry.classList.toggle('hidden', !rowShow.retry);
    el.btnShare.classList.toggle('hidden', !rowShow.share);
    el.btnWinMenu.classList.remove('hidden');
  }
  function fillWinText(d) {
    var t = FW.I18n.t, lines = [], m = d.mode || 'normal';
    winMode = m;
    el.winText.textContent = t('win.folds', { n: d.folds, m: d.target });
    var label, icon = 'right', isDaily = m === 'daily' && !!d.daily;
    el.winDaily.classList.add('hidden'); el.winStars.classList.remove('hidden'); el.winText.classList.remove('hidden'); el.winTomorrow.classList.add('hidden');
    el.winTitle.setAttribute('data-i18n', 'win.title'); el.winTitle.textContent = t('win.title');
    el.panelWin.classList.toggle('daily-win', isDaily);
    if (isDaily) { label = t('win.share'); icon = 'share'; lines = fillDailyWin(d); }
    else if (m === 'daily') { label = t('win.share'); icon = 'share'; lines.push(t('daily.streak', { n: d.streak | 0 })); lines.push(t('daily.tomorrow')); }
    else if (m === 'custom') { label = t('win.toEditor'); icon = 'editor'; }
    else if (m === 'friend') { label = t('win.menu'); icon = 'menu'; }
    else if (d.trial) { label = t(d.trial.kind === 'level' ? 'win.toFriendLevel' : 'win.toFriendDaily'); icon = 'play'; }
    else if (d.last) { label = t('win.menu'); icon = 'menu'; lines.push(d.allDone ? t('win.allDone') : t('win.last')); }
    else label = t('win.next');
    layoutWinButtons(isDaily ? d.daily : null);
    if (d.trial && !isDaily) el.btnShare.classList.add('hidden'); // пробный сгиб: делиться нечем
    var nn = d.outfits || []; // несколько новых нарядов сразу - одна строка, не больше трёх имён
    if (nn.length === 1) lines.push(t('win.newOutfit', { name: nn[0] }));
    else if (nn.length > 1) lines.push(t('win.newOutfits', { names: nn.slice(0, 3).join(', ') + (nn.length > 3 ? ' +' + (nn.length - 3) : '') }));
    el.btnNextLbl.textContent = label;
    el.btnNextIco.innerHTML = iconSvg(icon);
    el.btnWinMenu.classList.toggle('hidden', icon === 'menu' && !isDaily); // главная кнопка уже ведёт в меню
    el.btnWinMenuLbl.textContent = t('win.menu');
    el.winMsg.textContent = lines.join('\n');
    el.winMsg.className = lines.length ? '' : 'hidden';
  }

  function showWin(d) {
    var s = el.winStars.children;
    for (var i = 0; i < s.length; i++) s[i].className = i < d.stars ? 'star on' : 'star';
    lastWin = d;
    fillWinText(d);
    showPanel('Win');
    var isDaily = d.mode === 'daily' && !!d.daily;
    el.panelWin.classList.toggle('daily-win', isDaily); // showPanel сбрасывает className
    var two = !!d.two, W = two ? 190 : 120;
    var cv = el.winHero, ctx = prepCanvas(cv, W, 100);
    cv.style.width = W + 'px'; cv.style.height = '100px'; cv.style.marginLeft = (-W / 2) + 'px';
    if (two) { drawHeroFit(ctx, 58, 0, 100, 70, 'happy', undefined, 'fox'); drawHeroFit(ctx, 132, 0, 100, 70, 'happy', null, 'panda'); }
    else drawHeroFit(ctx, 60, 0, 100, 80, 'happy');
    cv.style.display = '';
    el.panelWin.classList.remove('no-hero');
    if (isDaily) { // герой целиком или не виден совсем: нужен зазор над окном под доску и героя
      var tb = $('topbar').getBoundingClientRect().bottom, top = el.panelWin.getBoundingClientRect().top;
      if (top - 78 - tb < 150) { cv.style.display = 'none'; el.panelWin.classList.add('no-hero'); }
    }
  }

  // запасной вариант «Поделиться»: поле с выделенным текстом
  function showShareField(text) {
    el.shareText.value = text;
    el.shareModal.className = '';
    uiState();
    try { el.shareText.focus(); el.shareText.select(); el.shareText.setSelectionRange(0, text.length); } catch (e) { /* ignore */ }
  }
  function hideShareField() { el.shareModal.className = 'hidden'; uiState(); }

  // ---------- экраны ----------
  function screenWorld(name) {
    var LM = FW.LevelManager;
    if (HOOKS[name] && HOOKS[name].world) return HOOKS[name].world();
    if (name === 'Levels') return viewWorld;
    if (name === 'Menu' || name === 'Outfits') return LM.worldOf(LM.nextPlayable());
    return gameWorld();
  }
  function gameWorld() { return h.currentWorld ? h.currentWorld() : FW.LevelManager.worldOf(h.currentLevel()); }

  // внешние экраны (screens.js): { parent, show(), layout(), world() }; разметка - <section id="screen<Name>">
  function registerScreen(name, opts) {
    if (SCREENS.indexOf(name) < 0) SCREENS.push(name);
    PARENT[name] = opts.parent || 'Menu';
    HOOKS[name] = opts;
  }

  function showScreen(name) {
    if (name && screen === null && leaveHook) leaveHook(); // уходим с поля на экран
    if (name) { hideOverlay(); hideToast(); }
    for (var i = 0; i < SCREENS.length; i++) {
      var sec = $('screen' + SCREENS[i]);
      if (sec) sec.className = 'screen' + (SCREENS[i] === name ? '' : ' hidden');
    }
    screen = name || null;
    document.body.classList.toggle('screen-open', !!screen);
    disarmReset();
    if (FW.Scenery && FW.Scenery.setGarland) FW.Scenery.setGarland(name !== 'Outfits');
    applyTheme(name ? screenWorld(name) : gameWorld());
    if (name !== 'Menu') stopRoadHero();
    if (name === 'Menu') { renderPlaySub(); renderDaily(); layoutMenu(); playAssemble(); }
    else if (name === 'Worlds') renderWorlds();
    else if (name === 'Levels') renderLevels();
    else if (name === 'Settings') { renderSettings(); layoutSettingsArt(); }
    else if (name && HOOKS[name]) HOOKS[name].show();
    uiState();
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

  // лента сгибов квадратами: k - остался, u - отменён, s - звезда; больше 12 -> первые 11 и +K
  function ribbonHtml(rib, star) {
    rib = String(rib || '');
    var s = '', i, lim = rib.length > 12 ? 11 : rib.length;
    for (i = 0; i < lim; i++) s += '<i class="' + (rib.charAt(i) === 'u' ? 'u' : 'k') + '"></i>';
    if (rib.length > 12) s += '<b>+' + (rib.length - 11) + '</b>';
    if (star) s += star === 'crown' ? '<i class="s c">' + iconSvg('crown') + '</i>' : '<i class="s"></i>';
    return s;
  }

  // ближайшая награда за серию: { name, left } или null, когда все серийные наряды получены
  function nextStreakReward(streak) {
    var O = FW.Outfits, best = null, st = O.stats();
    for (var i = 0; i < O.LIST.length; i++) {
      var o = O.LIST[i];
      if (o.days && !O.isUnlocked(o.id, st) && (!best || o.days < best.days)) best = o;
    }
    return best ? { id: best.id, name: FW.I18n.t('outfit.' + best.id), left: Math.max(1, best.days - streak) } : null;
  }

  // карточка загадки дня: номер, серия, награда; решено - галочка, лента, «Новая загадка завтра», «Поделиться»; без пула карточки нет
  function renderDaily() {
    var D = FW.Daily, today = D.todayString(), ok = D.available(today);
    el.dailyCard.classList.toggle('hidden', !ok);
    if (!ok) return;
    var dd = FW.Storage.getDaily(), v = D.view(dd, today), t = FW.I18n.t, n = D.number(today);
    var res = dd.res && dd.res.day === today ? dd.res : null, done = v.passed;
    el.dailyTitle.textContent = t('daily.title', { n: n });
    var parts = [], rw = null;
    if (v.streak > 0) parts.push('<span class="dc-fire">' + iconSvg('flame', 15) + t('daily.streak', { n: v.streak }) + '</span>');
    if (done) parts.push('<span>' + t('daily.newTomorrow') + '</span>');
    else { rw = nextStreakReward(v.streak); if (rw) parts.push('<span class="dc-reward"><canvas class="dc-outfit" aria-hidden="true"></canvas>' + t('daily.reward', { n: rw.left, name: rw.name }) + '</span>'); }
    if (!parts.length) parts.push('<span>' + t('daily.solve') + '</span>');
    el.dailySub.innerHTML = parts.join('');
    var oc = el.dailySub.querySelector('.dc-outfit');
    if (oc && rw) { var octx = prepCanvas(oc, 30, 30); oc.style.width = '30px'; oc.style.height = '30px'; try { drawHeroFit(octx, 15, 0, 30, 30, 'idle', rw.id); } catch (e) { oc.style.display = 'none'; } }
    el.dailyMark.classList.toggle('hidden', !done);
    el.btnDailyShare.classList.toggle('hidden', !done);
    el.dailyRibbon.classList.toggle('hidden', !(done && res));
    el.dailyRibbon.innerHTML = done && res ? ribbonHtml(res.rib, FW.Share.isPerfect(res) ? 'crown' : true) : '';
    el.dailyCard.classList.toggle('done', done);
    el.menuBtns.classList.toggle('novice', FW.LevelManager.passedCount() < 4); // новичку «Играть» сверху, загадка спокойнее ниже
    el.btnDaily.setAttribute('aria-label', el.dailyTitle.textContent + ', ' + el.dailySub.textContent + (done ? ', ' + t('daily.done') : ''));
  }

  function playAssemble() {
    var w = el.menuWrap;
    w.classList.remove('assemble');
    void w.offsetWidth; // перезапуск короткой CSS-анимации сборки (до 600 мс)
    w.classList.add('assemble');
  }

  // ---- герой, идущий по дороге острова в меню: отдельный слой, движение только transform (WAAPI), без rAF и таймеров ----
  var ROAD_T0 = 0.12, ROAD_T1 = 0.98, WALK_MS = 8000;
  function stopRoadHero() {
    var hh = el.menuHero;
    if (!hh) return;
    var as = hh.getAnimations ? hh.getAnimations({ subtree: true }) : [];
    for (var i = 0; i < as.length; i++) as[i].cancel();
  }
  // размеры и якорь героя из heroBounds: якорь - центр тени под ногами (0.79 нижней границы)
  function roadHeroMetrics(size, outfit) {
    var b = heroSpan(size, outfit), R = FW.Renderer, left = size * 0.65;
    try { if (R && R.heroBounds) { var bb = R.heroBounds(size, outfit); if (bb && isFinite(bb.right)) left = Math.abs(bb.right); } } catch (e) { /* запас */ }
    var cy = 2 - b.top, W = Math.ceil(left * 2 + 4), H = Math.ceil(cy + b.bottom + 2);
    return { cy: cy, W: W, H: H, ax: W / 2, ay: cy + 0.79 * b.bottom };
  }
  function layoutRoadHero(w, hh) {
    var host = el.menuHero, R = FW.Renderer;
    if (!host || !R || !R.islandRoadPoint) return;
    stopRoadHero();
    var cv = host.firstChild, outfit = curOutfit(undefined);
    var size = Math.min(hh * 0.27, w * 0.16), m = roadHeroMetrics(size, outfit);
    host.style.width = m.W + 'px'; host.style.height = m.H + 'px';
    var ctx = prepCanvas(cv, m.W, m.H);
    cv.style.width = m.W + 'px'; cv.style.height = m.H + 'px';
    drawHeroOn(ctx, m.ax, m.cy, size, 'idle', outfit);
    function frame(t, flip) {
      var p = R.islandRoadPoint(w, hh, t);
      return 'translate(' + (p.x - m.ax).toFixed(1) + 'px,' + (p.y - m.ay).toFixed(1) + 'px) scaleX(' + (flip ? -1 : 1) + ')';
    }
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    host.style.transform = frame(0.35, false);
    if (reduce || !host.animate) return;
    var kf = [], N = 36, i, t;
    kf.push({ offset: 0, transform: frame(ROAD_T0, false) });
    for (i = 0; i <= N; i++) { t = ROAD_T0 + (ROAD_T1 - ROAD_T0) * i / N; kf.push({ offset: 0.03 + 0.45 * i / N, transform: frame(t, false) }); }
    kf.push({ offset: 0.52, transform: frame(ROAD_T1, true) });
    for (i = N; i >= 0; i--) { t = ROAD_T0 + (ROAD_T1 - ROAD_T0) * i / N; kf.push({ offset: 0.55 + 0.42 * (N - i) / N, transform: frame(t, true) }); }
    kf.push({ offset: 1, transform: frame(ROAD_T0, false) });
    host.animate(kf, { duration: WALK_MS * 2, iterations: Infinity, easing: 'linear' });
    // шаги: покачивание и лёгкое сжатие вокруг подошв (точка опоры внизу), поэтому тень и ноги остаются на земле
    cv.style.transformOrigin = m.ax + 'px ' + m.ay + 'px';
    var sq = 'scale(1.05,0.93)', st = 'scale(0.98,1.03)';
    cv.animate([
      { transform: 'rotate(-3.5deg) ' + sq, offset: 0 }, { transform: 'rotate(0deg) ' + st, offset: 0.25 },
      { transform: 'rotate(3.5deg) ' + sq, offset: 0.5 }, { transform: 'rotate(0deg) ' + st, offset: 0.75 },
      { transform: 'rotate(-3.5deg) ' + sq, offset: 1 }
    ], { duration: WALK_MS / 10, iterations: Infinity, easing: 'ease-in-out' });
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
    drawScene(cv, world, w, hh);
    layoutRoadHero(w, hh);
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
      var skp = unlocked && st === 0 && LM.isSkipped(idx);
      b.className = 'level-btn' + (unlocked ? '' : ' locked') + (isCur ? ' current' : '') + (unlocked && st > 0 ? ' done' : '') + (skp ? ' skipped' : '');
      b.disabled = !unlocked;
      b.setAttribute('aria-label', FW.I18n.t('hud.level', { n: idx + 1 }) + (skp ? ', ' + FW.I18n.t('level.skippedAria') : ''));
      b.innerHTML = '<span class="num">' + (idx + 1) + '</span>' + (unlocked ? '' : '<span class="lk">' + iconSvg('lock', 14) + '</span>') + (skp ? '<span class="sk">' + iconSvg('skip', 14) + '</span>' : '');
      b.onclick = function () { h.onStartLevel(idx); };
      wrap.appendChild(b);
      if (unlocked) { var m = document.createElement('span'); m.className = 'mini'; m.innerHTML = starsRow(st); wrap.appendChild(m); }
      if (isCur) {
        var hc = document.createElement('canvas'); hc.className = 'lv-hero';
        wrap.appendChild(hc);
        drawHeroFit(prepCanvas(hc, 64, 64), 32, 0, 64, 52, 'idle');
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
    var R = FW.Renderer, size = Math.min(hh * 0.27, w * 0.16), oc = curOutfit(undefined), bs = heroSpan(size, oc);
    if (R && R.islandRoadPoint) { var rp = R.islandRoadPoint(w, hh, 0.38); drawHeroOn(ctx, rp.x, rp.y - 0.79 * bs.bottom, size, 'idle', oc); } // стоит на дороге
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
    init: init, setLevel: setLevel, setTitles: setTitles, registerScreen: registerScreen, showShareField: showShareField, hideShareField: hideShareField,
    drawHero: drawHeroOn, drawHeroFit: drawHeroFit, drawHeroSafe: drawHeroSafe, heroBounds: function (s, o) { return heroSpan(s, curOutfit(o)); }, roadHeroMetrics: roadHeroMetrics, hideToast: hideToast, setLeaveHook: function (fn) { leaveHook = fn; }, drawScene: drawScene, prepCanvas: prepCanvas, iconSvg: iconSvg, renderDaily: renderDaily, setStars: setStars, setCounter: setCounter, setUndoDim: setUndoDim,
    showTip: showTip, setTrial: setTrial, setHint: setHint, toast: toast, showPause: showPause, showWin: showWin,
    showScreen: showScreen, hideScreens: hideScreens, showLevels: showLevels, back: back, vibrate: vibrate,
    hideOverlay: hideOverlay, isOpen: isOpen, currentPanel: currentPanel, currentScreen: currentScreen,
    applyTheme: applyTheme
  };
})(window.FW = window.FW || {});
