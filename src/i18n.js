// Локализация: словари ru/en, t(key, params), data-i18n в HTML. Язык: сохранённый, иначе navigator.language (ru* -> ru, остальное -> en).
// data-i18n="key" - textContent; data-i18n-aria="key" - aria-label. Смена языка применяется сразу (без перезагрузки).
(function (FW) {
  'use strict';

  var ru = {
    'app.subtitle': 'Сложи мир — найди дорогу',
    'menu.play': 'Играть', 'menu.worlds': 'Миры', 'menu.settings': 'Настройки',
    'hud.undo': 'Отмена', 'hud.restart': 'Заново', 'hud.hint': 'Подсказка',
    'hud.counter': 'Сгибы: {n} / цель {m}', 'hud.level': 'Уровень {n}',
    'aria.backLevels': 'К уровням', 'aria.pause': 'Пауза', 'aria.stars': 'Звёзды', 'aria.back': 'Назад', 'aria.lang': 'Язык',
    'aria.prevWorld': 'Предыдущий мир', 'aria.nextWorld': 'Следующий мир',
    'pause.title': 'Пауза', 'pause.resume': 'Продолжить', 'pause.restart': 'Заново', 'pause.menu': 'В меню',
    'win.title': 'Уровень пройден!', 'win.folds': 'Сгибов: {n} (цель {m})',
    'win.allDone': 'Все уровни пройдены!', 'win.last': 'Это последний уровень. Вернись к непройденным!',
    'win.next': 'Дальше', 'win.retry': 'Ещё раз', 'win.menu': 'В меню',
    'worlds.title': 'Миры', 'levels.title': 'Уровни', 'settings.title': 'Настройки',
    'worlds.soon': 'Скоро', 'worlds.locked': 'Закрыт', 'worlds.after': 'Пройди: {w}',
    'levels.locked': 'Пройди предыдущий мир, чтобы открыть этот',
    'settings.music': 'Музыка', 'settings.sfx': 'Эффекты', 'settings.vibration': 'Вибрация', 'settings.language': 'Язык',
    'settings.on': 'Вкл', 'settings.off': 'Выкл', 'settings.langName': 'Русский',
    'settings.reset': 'Сбросить прогресс', 'settings.resetConfirm': 'Нажми ещё раз для сброса', 'settings.resetDone': 'Прогресс сброшен',
    'settings.tutorial': 'Показать обучение снова',
    'toast.noFold': 'Так сложить нельзя', 'toast.nothingUndo': 'Нечего отменять',
    'toast.already': 'Уровень уже в начальном состоянии', 'toast.hintStart': 'Подсказка работает с начала уровня — нажми «Заново»',
    'toast.noLine': 'Для такого свайпа нет линии сгиба', 'toast.otherSide': 'Так сложить нельзя — попробуй другую сторону',
    'world.0': 'Зелёный остров', 'world.1': 'Пустыня', 'world.2': 'Ледяной остров', 'world.3': 'Волшебный лес',
    'world.4': 'Облачный край', 'world.5': 'Лунная долина',
    'toast.pinned': 'Здесь булавка: эту половину не сложить',
    'tut.tap': 'Нажми на линию сгиба', 'tut.swipe': 'Теперь смахни в сторону руки',
    'tut.skip': 'Пропустить', 'tut.gotit': 'Понятно',
    'tut.undo': 'Ошибся? «Отмена» вернёт последний сгиб, «Заново» начнёт уровень сначала.',
    'tut.water': 'Вода топит дорогу: следи, чтобы путь не оказался на воде.',
    'tut.bridge': 'Мост остаётся дорогой, даже если сложен поверх воды.',
    'tut.pin': 'Булавка прикалывает клетку: половину с булавкой складывать нельзя. Но накрыть её другой половиной можно.',
    'tut.portal': 'Два портала связаны: войдя в один, герой выйдет из другого.',
    'tip.fold': 'Нажми на линию и смахни, чтобы сложить',
    'tip.mirror': 'Сгиб зеркалит рисунок: угол переворачивается',
    'tip.small': 'Складывается только меньшая половина',
    'tip.water': 'Вода топит дорогу: не клади путь на воду',
    'tip.bridge': 'Мост ложится поверх воды и остаётся дорогой'
  };

  var en = {
    'app.subtitle': 'Fold the world, find the road',
    'menu.play': 'Play', 'menu.worlds': 'Worlds', 'menu.settings': 'Settings',
    'hud.undo': 'Undo', 'hud.restart': 'Restart', 'hud.hint': 'Hint',
    'hud.counter': 'Folds: {n} / goal {m}', 'hud.level': 'Level {n}',
    'aria.backLevels': 'Back to levels', 'aria.pause': 'Pause', 'aria.stars': 'Stars', 'aria.back': 'Back', 'aria.lang': 'Language',
    'aria.prevWorld': 'Previous world', 'aria.nextWorld': 'Next world',
    'pause.title': 'Paused', 'pause.resume': 'Resume', 'pause.restart': 'Restart', 'pause.menu': 'Menu',
    'win.title': 'Level complete!', 'win.folds': 'Folds: {n} (goal {m})',
    'win.allDone': 'All levels complete!', 'win.last': 'That was the last level. Go back to the ones you missed!',
    'win.next': 'Next', 'win.retry': 'Retry', 'win.menu': 'Menu',
    'worlds.title': 'Worlds', 'levels.title': 'Levels', 'settings.title': 'Settings',
    'worlds.soon': 'Soon', 'worlds.locked': 'Locked', 'worlds.after': 'Finish: {w}',
    'levels.locked': 'Finish the previous world to unlock this one',
    'settings.music': 'Music', 'settings.sfx': 'Effects', 'settings.vibration': 'Vibration', 'settings.language': 'Language',
    'settings.on': 'On', 'settings.off': 'Off', 'settings.langName': 'English',
    'settings.reset': 'Reset progress', 'settings.resetConfirm': 'Tap again to reset', 'settings.resetDone': 'Progress reset',
    'settings.tutorial': 'Show tutorial again',
    'toast.noFold': "Can't fold that way", 'toast.nothingUndo': 'Nothing to undo',
    'toast.already': 'The level is already at the start', 'toast.hintStart': 'Hints work from the start: tap Restart',
    'toast.noLine': 'No fold line for that swipe', 'toast.otherSide': "Can't fold that way. Try the other side",
    'world.0': 'Green Island', 'world.1': 'Desert', 'world.2': 'Frozen Island', 'world.3': 'Magic Forest',
    'world.4': 'Cloud Realm', 'world.5': 'Moon Valley',
    'toast.pinned': "There is a pin here: that half can't be folded",
    'tut.tap': 'Tap the fold line', 'tut.swipe': 'Now swipe in the direction of the hand',
    'tut.skip': 'Skip', 'tut.gotit': 'Got it',
    'tut.undo': 'Made a mistake? Undo takes back your last fold, Restart begins the level again.',
    'tut.water': 'Water drowns the road: keep your path off the water.',
    'tut.bridge': 'A bridge stays a road, even when folded over water.',
    'tut.pin': 'A pin fastens its square: a half with a pin cannot be folded, but you can fold another half over it.',
    'tut.portal': 'The two portals are linked: step into one and the hero comes out of the other.',
    'tip.fold': 'Tap a line, then swipe to fold',
    'tip.mirror': 'A fold mirrors the picture: corners flip',
    'tip.small': 'Only the smaller half can fold',
    'tip.water': 'Water drowns the road: keep the path off it',
    'tip.bridge': 'A bridge stays a road, even over water'
  };

  var dicts = { ru: ru, en: en };
  var lang = 'ru', listeners = [];

  function detect() {
    var nl = '';
    try { nl = (navigator.language || (navigator.languages && navigator.languages[0]) || '').toLowerCase(); } catch (e) { nl = ''; }
    return nl.indexOf('ru') === 0 ? 'ru' : 'en';
  }

  function t(key, params) {
    var s = dicts[lang][key];
    if (s === undefined) {
      s = ru[key];
      if (s === undefined) { try { console.warn('i18n: нет ключа ' + key); } catch (e) { /* ignore */ } return key; }
      try { console.warn('i18n: нет перевода ' + lang + ': ' + key); } catch (e2) { /* ignore */ }
    }
    if (params) s = s.replace(/\{(\w+)\}/g, function (m, k) { return params[k] !== undefined ? params[k] : m; });
    return s;
  }

  function apply(root) {
    if (!root || !root.querySelectorAll) return;
    var i, n = root.querySelectorAll('[data-i18n]');
    for (i = 0; i < n.length; i++) n[i].textContent = t(n[i].getAttribute('data-i18n'));
    n = root.querySelectorAll('[data-i18n-aria]');
    for (i = 0; i < n.length; i++) n[i].setAttribute('aria-label', t(n[i].getAttribute('data-i18n-aria')));
  }

  function setLang(l, persist) {
    if (!dicts[l]) return lang;
    lang = l;
    try { document.documentElement.setAttribute('lang', l); } catch (e) { /* ignore */ }
    if (persist !== false) { try { FW.Storage.setSettings({ language: l }); } catch (e2) { /* ignore */ } }
    try { apply(document); } catch (e3) { /* ignore */ }
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](l); } catch (e4) { /* ignore */ } }
    return lang;
  }

  function init() {
    var saved = null;
    try { saved = FW.Storage.getSettings().language; } catch (e) { saved = null; }
    setLang(saved || detect(), false);
  }

  FW.I18n = {
    dicts: dicts, t: t, apply: apply, setLang: setLang, getLang: function () { return lang; },
    detect: detect, init: init, onChange: function (fn) { listeners.push(fn); }
  };
})(window.FW = window.FW || {});
