// solver.js - решатель и оценка сложности: поиск по ходам listMoves. Без DOM.
// FW.Solver: solve, solveState, optimalFirstMoves, moveToString, difficulty. FW.SolverBot - прежнее имя (псевдоним).
// Предел числа состояний (MAX_STATES) защищает от чужих уровней из ссылки: при превышении поиск
// прекращается, результат помечен tooBig: true.
(function (FW) {
  'use strict';

  var MAX_STATES = 20000;

  function key(state) {
    return FW.Board.serialize(state.board) + '|' + JSON.stringify(state.lines);
  }

  // BFS от состояния; -> { minFolds, solution:[moves], explored } или null (нет решения до maxDepth).
  // Если исследовано больше maxStates состояний: { tooBig:true, minFolds:null, solution:null, explored }.
  function solveState(start, maxDepth, maxStates) {
    var limit = maxStates || MAX_STATES;
    var explored = 1;
    if (FW.Game.isSolved(start)) return { minFolds: 0, solution: [], explored: explored };
    var seen = {};
    seen[key(start)] = true;
    var frontier = [{ state: start, path: [] }];
    for (var depth = 1; depth <= maxDepth; depth++) {
      var next = [];
      for (var i = 0; i < frontier.length; i++) {
        var node = frontier[i];
        var moves = FW.Folding.listMoves(node.state);
        for (var m = 0; m < moves.length; m++) {
          var s = FW.Game.applyMove(node.state, moves[m]);
          if (!s) continue;
          explored++;
          if (explored > limit) return { tooBig: true, minFolds: null, solution: null, explored: explored };
          var path = node.path.concat([moves[m]]);
          if (FW.Game.isSolved(s)) return { minFolds: depth, solution: path, explored: explored };
          var k = key(s);
          if (seen[k]) continue;
          seen[k] = true;
          next.push({ state: s, path: path });
        }
      }
      frontier = next;
      if (!frontier.length) break;
    }
    return null;
  }

  function solve(levelDef, maxDepth) {
    return solveState(FW.Game.createLevelState(levelDef), maxDepth === undefined ? 12 : maxDepth);
  }

  // Все ходы, с которых начинается хотя бы одно оптимальное решение
  function optimalFirstMoves(levelDef, maxDepth) {
    var s0 = FW.Game.createLevelState(levelDef);
    var best = solveState(s0, maxDepth);
    if (!best || best.tooBig || best.minFolds === 0) return [];
    var result = [], moves = FW.Folding.listMoves(s0);
    for (var i = 0; i < moves.length; i++) {
      var s1 = FW.Game.applyMove(s0, moves[i]);
      if (!s1) continue;
      var r = solveState(s1, best.minFolds - 1);
      if (r && !r.tooBig && r.minFolds === best.minFolds - 1) result.push(moves[i]);
    }
    return result;
  }

  function moveToString(mv) { return mv.axis + mv.at + ' ' + mv.side; }

  var LIMIT = { limit: true };

  // Показатель сложности (docs/RULES.md). Перебор всех различных состояний (память по ключу), решённое состояние
  // дальше не раскрывается.
  //  target       - минимум сгибов до победы (null, если уровень нерешаем);
  //  p            - вероятность решить, выбирая каждый допустимый ход случайно (тупик = 0);
  //  states       - число различных достижимых состояний (включая начальное);
  //  dead         - сколько из них не ведут к победе ни при каких ходах;
  //  optimalCount - число оптимальных решений (последовательностей ходов длиной target);
  //  firstAll     - число допустимых первых ходов; firstGood - из них начинающих оптимальное решение.
  // Если состояний больше maxStates: { tooBig:true, states, target:null, p:null, ... }.
  function difficulty(levelDef, maxStates) {
    var limit = maxStates || MAX_STATES;
    var memo = {}, count = 0, dead = 0;

    function visit(state) {
      var k = key(state);
      var m = memo[k];
      if (m) return m;
      if (++count > limit) throw LIMIT;
      if (FW.Game.isSolved(state)) { m = { p: 1, dist: 0, cnt: 1 }; memo[k] = m; return m; }
      var moves = FW.Folding.listMoves(state);
      var sum = 0, best = Infinity, n = 0, kids = [];
      for (var i = 0; i < moves.length; i++) {
        var s = FW.Game.applyMove(state, moves[i]);
        if (!s) continue;
        var c = visit(s);
        kids.push(c);
        n++;
        sum += c.p;
        if (c.dist < best) best = c.dist;
      }
      m = { p: n ? sum / n : 0, dist: n ? best + 1 : Infinity, cnt: 0 };
      if (m.dist === Infinity) { dead++; m.dist = Infinity; }
      else for (var j = 0; j < kids.length; j++) if (kids[j].dist === best) m.cnt += kids[j].cnt;
      memo[k] = m;
      return m;
    }

    var s0 = FW.Game.createLevelState(levelDef);
    var root;
    try { root = visit(s0); }
    catch (e) {
      if (e !== LIMIT) throw e;
      return { tooBig: true, states: count - 1, target: null, p: null, dead: null, optimalCount: null, firstGood: null, firstAll: null };
    }
    var firstAll = 0, firstGood = 0;
    if (root.dist !== 0 && root.dist !== Infinity) {
      var moves0 = FW.Folding.listMoves(s0);
      for (var i = 0; i < moves0.length; i++) {
        var s1 = FW.Game.applyMove(s0, moves0[i]);
        if (!s1) continue;
        firstAll++;
        if (memo[key(s1)].dist === root.dist - 1) firstGood++;
      }
    }
    return {
      target: root.dist === Infinity ? null : root.dist,
      p: root.p, dead: dead, states: count,
      optimalCount: root.dist === Infinity ? 0 : root.cnt,
      firstGood: firstGood, firstAll: firstAll
    };
  }

  FW.Solver = {
    MAX_STATES: MAX_STATES,
    solve: solve, solveState: solveState, optimalFirstMoves: optimalFirstMoves, moveToString: moveToString,
    difficulty: difficulty
  };
  FW.SolverBot = FW.Solver;
})(window.FW = window.FW || {});
