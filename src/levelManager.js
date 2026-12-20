// levelManager.js - доступ к уровням, мирам и прогрессу (через FW.Storage). Без DOM.
(function (FW) {
  'use strict';
  var WORLDS = [{}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}]; // 12 миров; названия - в i18n (world.N)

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
    worldMaxStars: function (w) { return levelsOfWorld(w).length * 3; },
    worldHasLevels: function (w) { return levelsOfWorld(w).length > 0; },
    // мир открыт, если в нём есть уровни и открыт его первый уровень
    isWorldUnlocked: function (w) {
      var l = levelsOfWorld(w);
      return l.length > 0 && LM.isLevelUnlocked(l[0]);
    },
    // следующий непройденный открытый уровень вперёд; пропущенные - когда впереди ничего нет; если всё пройдено - последний
    nextPlayable: function () {
      var i, firstSkipped = -1;
      for (i = 0; i < FW.Levels.length; i++) {
        if (LM.isLevelUnlocked(i) && LM.getStars(i) === 0) {
          if (LM.isSkipped(i)) { if (firstSkipped < 0) firstSkipped = i; } else return i;
        }
      }
      return firstSkipped >= 0 ? firstSkipped : FW.Levels.length - 1;
    },
    isSkipped: function (i) { return FW.Storage.isSkipped(idOf(i)); },
    canSkip: function (i) { return i < FW.Levels.length - 1 && LM.getStars(i) === 0 && !LM.isSkipped(i); },
    skip: function (i) { return LM.canSkip(i) ? FW.Storage.setSkipped(idOf(i)) : false; },
    passedCount: function () { var n = 0; for (var i = 0; i < FW.Levels.length; i++) if (LM.getStars(i) > 0) n++; return n; },
    allDone: function () {
      for (var i = 0; i < FW.Levels.length; i++) if (LM.getStars(i) === 0) return false;
      return true;
    }
  };
  FW.LevelManager = LM;
})(window.FW = window.FW || {});
