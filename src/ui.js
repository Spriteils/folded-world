// ui.js - DOM-интерфейс: панели игры, оверлеи (пауза/победа) и экраны (меню, миры, уровни, настройки).
(function (FW) {
  'use strict';
  var el = {}, toastTimer = null, current = null, screen = null, h = {};
  var viewWorld = 0, resetArmed = false, resetTimer = null;
  var PARENT = { Worlds: 'Menu', Levels: 'Worlds', Settings: 'Menu' };
  var SCREENS = ['Menu', 'Worlds', 'Levels', 'Settings'];

  function $(id) { return document.getElementById(id); }
  function stars3(n, filled, empty) {
    var s = '';
    for (var k = 0; k < 3; k++) s += k < n ? filled : empty;
    return s;
  }

  function init(handlers) {
    h = handlers;
    var ids = ['btnBack', 'btnPause', 'btnUndo', 'btnRestart', 'btnHint', 'worldName', 'levelName', 'stars',
      'tip', 'toast', 'counter', 'overlay', 'panelPause', 'panelWin', 'btnResume',
      'btnPauseRestart', 'btnPauseMenu', 'winStars', 'winText', 'winMsg', 'btnNext', 'btnRetry', 'btnWinMenu',
      'screenMenu', 'screenWorlds', 'screenLevels', 'screenSettings', 'btnPlay', 'btnWorlds', 'btnSettings',
      'btnWorldsBack', 'worldList', 'btnLevelsBack', 'btnWorldPrev', 'btnWorldNext', 'worldSwitchName',
      'levelGrid', 'levelsNote', 'btnSettingsBack', 'rngMusic', 'rngSfx', 'btnVibration', 'btnLang',
      'btnResetProgress', 'btnTutorial'];
    for (var i = 0; i < ids.length; i++) el[ids[i]] = $(ids[i]);
    FW.Storage.onExternalChange = function () { if (screen === "Worlds") renderWorlds(); else if (screen === "Levels") renderLevels(); };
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

    el.rngMusic.oninput = function () { FW.Storage.setSettings({ music: el.rngMusic.value / 100 }); FW.Audio.refresh(); };
    el.rngSfx.oninput = function () { FW.Storage.setSettings({ sfx: el.rngSfx.value / 100 }); FW.Audio.refresh(); };
    el.btnTutorial.onclick = function () { if (h.onTutorialAgain) h.onTutorialAgain(); };
    el.btnLang.onclick = function () { FW.I18n.setLang(FW.I18n.getLang() === 'ru' ? 'en' : 'ru'); };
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
  }

  // смена языка: перерисовать динамические строки открытых экранов
  function refreshLanguage() {
    disarmReset();
    el.toast.textContent = ''; el.toast.className = '';
    if (lastWin) fillWinText(lastWin);
    renderSettings();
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
      s[i].className = i < n ? (grew && i >= prevStars ? "star on bump" : "star on") : "star";
      s[i].textContent = i < n ? '★' : '☆';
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
    if (name) {
      el['panel' + name].className = 'panel';
      el.overlay.className = '';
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
      el.btnNext.textContent = FW.I18n.t('win.menu');
    } else {
      el.winMsg.className = 'hidden';
      el.btnNext.textContent = FW.I18n.t('win.next');
    }
  }

  function showWin(d) {
    var s = el.winStars.children;
    for (var i = 0; i < s.length; i++) s[i].className = i < d.stars ? 'star on' : 'star';
    lastWin = d;
    fillWinText(d);
    showPanel('Win');
  }

  // ---------- экраны ----------
  function showScreen(name) {
    if (name) hideOverlay();
    for (var i = 0; i < SCREENS.length; i++) {
      el['screen' + SCREENS[i]].className = 'screen' + (SCREENS[i] === name ? '' : ' hidden');
    }
    screen = name || null;
    disarmReset();
    if (name === 'Worlds') renderWorlds();
    else if (name === 'Levels') renderLevels();
    else if (name === 'Settings') renderSettings();
  }

  function hideScreens() { showScreen(null); }

  // шаг назад по экранам; true, если что-то закрыли
  function back() {
    if (screen && PARENT[screen]) { showScreen(PARENT[screen]); return true; }
    return false;
  }

  function renderWorlds() {
    var LM = FW.LevelManager;
    el.worldList.innerHTML = '';
    for (var w = 0; w < LM.worldCount(); w++) {
      (function (w) {
        var has = LM.worldHasLevels(w), open = LM.isWorldUnlocked(w);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'world-card world-' + w + (open ? '' : ' locked');
        var info;
        if (!has) info = FW.I18n.t('worlds.soon');
        else if (!open) info = FW.I18n.t('worlds.locked');
        else info = '★ ' + LM.worldStars(w) + ' / ' + LM.worldMaxStars(w);
        var th = FW.Themes.get(w);
        b.style.background = "linear-gradient(90deg, " + th.ui.card[0] + ", " + th.ui.card[1] + ")";
        var ic = document.createElement("canvas");
        ic.className = "wc-icon"; ic.width = 96; ic.height = 96;
        FW.Renderer.drawIcon(ic.getContext("2d"), w, 96);
        var nm = document.createElement("span"), inf = document.createElement("span");
        nm.className = "wc-name"; inf.className = "wc-info";
        nm.textContent = LM.worldNameById(w);
        inf.textContent = info;
        b.appendChild(ic); b.appendChild(nm); b.appendChild(inf);
        b.disabled = !open;
        b.onclick = function () { viewWorld = w; showScreen('Levels'); };
        el.worldList.appendChild(b);
      })(w);
    }
  }

  function stepWorld(d) {
    var n = viewWorld + d;
    if (n < 0 || n >= FW.LevelManager.worldCount()) return;
    viewWorld = n;
    renderLevels();
  }

  function renderLevels() {
    var LM = FW.LevelManager, w = viewWorld;
    var list = LM.levelsOfWorld(w), open = LM.isWorldUnlocked(w);
    el.worldSwitchName.textContent = LM.worldNameById(w);
    el.btnWorldPrev.disabled = w <= 0;
    el.btnWorldNext.disabled = w >= LM.worldCount() - 1;
    el.levelGrid.innerHTML = '';
    el.levelsNote.className = 'note hidden';
    if (!list.length) { el.levelsNote.textContent = FW.I18n.t('worlds.soon'); el.levelsNote.className = 'note'; return; }
    if (!open) { el.levelsNote.textContent = FW.I18n.t('levels.locked'); el.levelsNote.className = 'note'; }
    list.forEach(function (idx) {
      var unlocked = LM.isLevelUnlocked(idx), st = LM.getStars(idx);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'level-btn' + (unlocked ? '' : ' locked') + (idx === h.currentLevel() ? ' current' : '');
      b.disabled = !unlocked;
      var label = unlocked ? String(idx + 1) : '🔒';
      b.innerHTML = label + '<span class="mini">' + (unlocked ? stars3(st, '★', '☆') : '&nbsp;') + '</span>';
      b.onclick = function () { h.onStartLevel(idx); };
      el.levelGrid.appendChild(b);
    });
  }

  function showLevels(world) {
    viewWorld = Math.max(0, Math.min(FW.LevelManager.worldCount() - 1, world | 0));
    showScreen('Levels');
  }

  function renderSettings() {
    var s = FW.Storage.getSettings();
    el.rngMusic.value = Math.round(s.music * 100);
    el.rngSfx.value = Math.round(s.sfx * 100);
    el.btnVibration.textContent = FW.I18n.t(s.vibration ? 'settings.on' : 'settings.off');
    el.btnLang.textContent = FW.I18n.t('settings.langName');
    el.btnVibration.className = 'toggle' + (s.vibration ? ' on' : '');
    el.btnVibration.setAttribute('aria-checked', s.vibration ? 'true' : 'false');
  }

  FW.UI = {
    init: init, setLevel: setLevel, setStars: setStars, setCounter: setCounter, setUndoDim: setUndoDim,
    showTip: showTip, toast: toast, showPause: showPause, showWin: showWin,
    showScreen: showScreen, hideScreens: hideScreens, showLevels: showLevels, back: back, vibrate: vibrate,
    hideOverlay: hideOverlay, isOpen: isOpen, currentPanel: currentPanel, currentScreen: currentScreen
  };
})(window.FW = window.FW || {});
