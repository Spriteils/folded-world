// game.js - состояние уровня: создание, ход, Undo, Restart, победа, звёзды. Без DOM.
// Состояние: { board, lines, history: [предыдущие состояния], folds }.
(function (FW) {
  'use strict';

  function createLevelState(levelDef) {
    var lines = [];
    for (var i = 0; i < levelDef.lines.length; i++) {
      lines.push({ axis: levelDef.lines[i].axis, at: levelDef.lines[i].at });
    }
    return { board: FW.Board.parseMap(levelDef.map, levelDef.pins), lines: lines, history: [], folds: 0 };
  }

  // Новое состояние или null, если ход недопустим
  function applyMove(state, move) {
    return FW.Folding.fold(state, move);
  }

  // Предыдущее состояние; если истории нет - то же самое состояние
  function undo(state) {
    if (!state.history.length) return state;
    return state.history[state.history.length - 1];
  }

  // Исходный уровень (первое состояние истории), либо само состояние, если ходов не было
  function restart(state) {
    return state.history.length ? state.history[0] : state;
  }


  // Решён, когда есть маршрут первого героя и (если есть вторая пара) маршрут второго
  function isSolved(state) {
    var r = FW.Pathfinding.findRoutes(state.board);
    return r.a !== null && r.b !== null;
  }

  function stars(folds, target) {
    if (folds <= target) return 3;
    if (folds === target + 1) return 2;
    return 1;
  }

  FW.Game = {
    createLevelState: createLevelState, applyMove: applyMove, undo: undo,
    restart: restart, isSolved: isSolved, stars: stars
  };
})(window.FW = window.FW || {});
