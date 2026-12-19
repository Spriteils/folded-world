// pathfinding.js - поиск маршрута start -> goal (BFS). Без DOM.
// Порталы: если на доске ровно два портала, из одного можно за один шаг перейти в другой.
// Ключ/дверь: BFS идёт по состояниям (клетка, есть ли ключ); в дверь можно войти только с ключом.
// Маршрут может повторять клетки (зашёл за ключом в тупик и вернулся).
(function (FW) {
  'use strict';
  var B = FW.Board;

  var DIRS = [
    { d: B.UP, dx: 0, dy: -1 },
    { d: B.RIGHT, dx: 1, dy: 0 },
    { d: B.DOWN, dx: 0, dy: 1 },
    { d: B.LEFT, dx: -1, dy: 0 }
  ];

  // индексы порталов, если их ровно два; иначе null (один портал - обычный перекрёсток)
  function portalPair(board) {
    var found = [];
    for (var i = 0; i < board.cells.length; i++) {
      if (board.cells[i].type === B.TYPES.PORTAL) found.push(i);
    }
    return found.length === 2 ? found : null;
  }

  function findType(board, type) {
    for (var i = 0; i < board.cells.length; i++) if (board.cells[i].type === type) return i;
    return -1;
  }

  // Общий BFS: маршрут от клетки с типом startType до клетки с типом goalType или null.
  // Состояние = клетка * 2 + (1, если ключ уже взят). Порядок обхода тот же, что и без ключей.
  // opts.doorOpen - дверь проходима без ключа; opts.needKey - маршрут обязан взять ключ до цели.
  function search(board, startType, goalType, opts) {
    opts = opts || {};
    var w = board.w, h = board.h, n = board.cells.length;
    var start = findType(board, startType), goal = findType(board, goalType);
    if (start < 0 || goal < 0) return null;
    var pair = portalPair(board);
    var KEY = B.TYPES.KEY, DOOR = B.TYPES.DOOR;

    var prev = [], i;
    for (i = 0; i < n * 2; i++) prev.push(-2); // -2 не посещено, -1 начало
    var s0 = start * 2 + (board.cells[start].type === KEY ? 1 : 0);
    prev[s0] = -1;
    var queue = [s0], head = 0, found = -1;
    while (head < queue.length) {
      var st = queue[head++];
      var cur = st >> 1, hasKey = st & 1;
      if (cur === goal && (!opts.needKey || hasKey)) { found = st; break; }
      var cx = cur % w, cy = (cur - cx) / w;
      var a = board.cells[cur];
      for (var k = 0; k < DIRS.length; k++) {
        var dir = DIRS[k];
        if (!(a.conn & dir.d)) continue;
        var nx = cx + dir.dx, ny = cy + dir.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var ni = ny * w + nx;
        var b = board.cells[ni];
        if (!B.isWalkable(b)) continue;
        if (!(b.conn & B.opposite(dir.d))) continue;
        if (b.type === DOOR && !hasKey && !opts.doorOpen) continue;
        var ns = ni * 2 + (hasKey || b.type === KEY ? 1 : 0);
        if (prev[ns] !== -2) continue;
        prev[ns] = st;
        queue.push(ns);
      }
      if (pair && (cur === pair[0] || cur === pair[1])) {
        var other = cur === pair[0] ? pair[1] : pair[0];
        var os = other * 2 + hasKey;
        if (prev[os] === -2) { prev[os] = st; queue.push(os); }
      }
    }
    if (found < 0) return null;
    var route = [];
    for (var p = found; p !== -1; p = prev[p]) {
      var c = p >> 1;
      route.push({ x: c % w, y: (c - (c % w)) / w });
    }
    route.reverse();
    return route;
  }

  // -> массив {x,y} от start до goal включительно (первый герой), либо null.
  // Прыжок через портал - две подряд идущие клетки порталов (не соседние).
  function findRoute(board) {
    return search(board, B.TYPES.START, B.TYPES.GOAL);
  }

  // -> { a: маршрут первого героя | null, b: маршрут второго героя | null | undefined }.
  // b === undefined, если на доске нет ни start2, ни goal2; null, если пара есть (или неполна), но маршрута нет.
  // Общий ключ (версия 11): если герою нужна дверь, а ключ достаёт только другой герой, то маршрут достающего
  // проходит через ключ к его цели, а first = 'a' | 'b' - кто идёт первым. Иначе first = null.
  function passesKey(board, route) {
    var k = findType(board, B.TYPES.KEY);
    if (k < 0 || !route) return false;
    for (var i = 0; i < route.length; i++) if (route[i].y * board.w + route[i].x === k) return true;
    return false;
  }
  function findRoutes(board) {
    var T = B.TYPES, res = { a: findRoute(board), b: undefined, first: null };
    if (findType(board, T.START2) >= 0 || findType(board, T.GOAL2) >= 0) {
      res.b = search(board, T.START2, T.GOAL2);
      if ((res.a === null) !== (res.b === null) && findType(board, T.KEY) >= 0 && findType(board, T.DOOR) >= 0) {
        var aNeeds = res.a === null;   // герою a нужна дверь, ключ должен достать b (или наоборот)
        var needy = aNeeds ? search(board, T.START, T.GOAL, { doorOpen: true }) : search(board, T.START2, T.GOAL2, { doorOpen: true });
        if (needy) {
          var getter = aNeeds ? res.b : res.a;
          if (!passesKey(board, getter)) getter = aNeeds ? search(board, T.START2, T.GOAL2, { needKey: true }) : search(board, T.START, T.GOAL, { needKey: true });
          if (getter) {
            if (aNeeds) { res.a = needy; res.b = getter; res.first = 'b'; } else { res.b = needy; res.a = getter; res.first = 'a'; }
          }
        }
      }
    }
    return res;
  }

  // Клетки, до которых герой доходит сейчас. Дверь открыта для обоих, если хотя бы один герой доходит до ключа без двери.
  // -> { a: [bool на клетку], b: [bool...] | null }
  function flood(board, start, doorPass) {
    var w = board.w, h = board.h, n = board.cells.length, seen = [], i;
    for (i = 0; i < n; i++) seen.push(false);
    if (start < 0) return seen;
    var pair = portalPair(board), DOOR = B.TYPES.DOOR, stack = [start];
    seen[start] = true;
    while (stack.length) {
      var cur = stack.pop(), cx = cur % w, cy = (cur - cx) / w, a = board.cells[cur];
      for (var k = 0; k < DIRS.length; k++) {
        var dir = DIRS[k];
        if (!(a.conn & dir.d)) continue;
        var nx = cx + dir.dx, ny = cy + dir.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var ni = ny * w + nx, b = board.cells[ni];
        if (seen[ni] || !B.isWalkable(b) || !(b.conn & B.opposite(dir.d))) continue;
        if (b.type === DOOR && !doorPass) continue;
        seen[ni] = true; stack.push(ni);
      }
      if (pair && (cur === pair[0] || cur === pair[1])) {
        var o = cur === pair[0] ? pair[1] : pair[0];
        if (!seen[o]) { seen[o] = true; stack.push(o); }
      }
    }
    return seen;
  }
  function reach(board) {
    var T = B.TYPES, sa = findType(board, T.START), sb = findType(board, T.START2), key = findType(board, T.KEY);
    var open = false;
    if (key >= 0) open = flood(board, sa, false)[key] || (sb >= 0 && flood(board, sb, false)[key]);
    return { a: flood(board, sa, open), b: sb >= 0 ? flood(board, sb, open) : null };
  }

  // шаг маршрута между несоседними клетками - прыжок через портал
  function isJump(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) !== 1; }

  // Длительность шагов маршрута в условных единицах: обычный шаг = 1, прыжок через портал = 2 (~300 мс при 150 мс/ед.)
  function stepWeight(route, i) { return isJump(route[i], route[i + 1]) ? 2 : 1; }
  function routeUnits(route) {
    var u = 0;
    for (var i = 0; i + 1 < route.length; i++) u += stepWeight(route, i);
    return u;
  }
  // положение при прогрессе p (0..1) вдоль маршрута -> { i: номер шага, fr: 0..1 внутри шага, jump: bool }
  function locate(route, p) {
    var total = routeUnits(route), f = Math.max(0, Math.min(1, p)) * total;
    for (var i = 0; i + 1 < route.length; i++) {
      var w = stepWeight(route, i);
      if (f < w || i + 2 >= route.length) return { i: i, fr: Math.min(1, f / w), jump: w === 2 };
      f -= w;
    }
    return { i: 0, fr: 0, jump: false };
  }

  FW.Pathfinding = { findRoute: findRoute, findRoutes: findRoutes, reach: reach, isJump: isJump, routeUnits: routeUnits, locate: locate };
})(window.FW = window.FW || {});
