// levelManager.js - доступ к уровням, мирам и прогрессу (через FW.Storage). Без DOM.
(function (FW) {
  'use strict';
  var WORLDS = [{ name: 'Зелёный остров' }, { name: 'Пустыня' }, { name: 'Ледяной остров' }, { name: 'Волшебный лес' }];
  var PER_WORLD = 5;

  function worldOf(i) { return FW.Levels[i].world || 0; }
  function idOf(i) { return FW.Levels[i].id; }

  function levelsOfWorld(w) {
    var r = [];
    for (var i = 0; i < FW.Levels.length; i++) if (worldOf(i) === w) r.push(i);
    return r;
  }

  var LM = {
    worldCount: function () { return WORLDS.length; },
    worldNameById: function (w) { return FW.I18n.t('world.' + w); },
    worldOf: worldOf,
    levelsOfWorld: levelsOfWorld,
    count: function () { return FW.Levels.length; },
    get: function (i) { return FW.Levels[i]; },
    isLast: function (i) { return i >= FW.Levels.length - 1; },
    worldName: function (i) { return FW.I18n.t('world.' + worldOf(i)); },
    getStars: function (i) { return FW.Storage.getStars(idOf(i)); },
    saveStars: function (i, stars) { return FW.Storage.setBest(idOf(i), stars); },
    isLevelUnlocked: function (i) { return FW.Storage.isUnlocked(idOf(i)); },
    worldStars: function (w) {
      var s = 0, l = levelsOfWorld(w);
      for (var k = 0; k < l.length; k++) s += LM.getStars(l[k]);
      return s;
    },
    worldMaxStars: function () { return PER_WORLD * 3; },
    worldHasLevels: function (w) { return levelsOfWorld(w).length > 0; },
    // мир открыт, если в нём есть уровни и открыт его первый уровень
    isWorldUnlocked: function (w) {
      var l = levelsOfWorld(w);
      return l.length > 0 && LM.isLevelUnlocked(l[0]);
    },
    // следующий непройденный открытый уровень; если всё пройдено - последний
    nextPlayable: function () {
      for (var i = 0; i < FW.Levels.length; i++) {
        if (LM.isLevelUnlocked(i) && LM.getStars(i) === 0) return i;
      }
      return FW.Levels.length - 1;
    },
    allDone: function () {
      for (var i = 0; i < FW.Levels.length; i++) if (LM.getStars(i) === 0) return false;
      return true;
    }
  };
  FW.LevelManager = LM;
})(window.FW = window.FW || {});
