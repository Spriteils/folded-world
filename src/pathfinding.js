// pathfinding.js - поиск маршрута start -> goal (BFS). Без DOM.
// Порталы: если на доске ровно два портала, из одного можно за один шаг перейти в другой.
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

  // -> массив {x,y} от start до goal включительно, либо null.
  // Прыжок через портал - две подряд идущие клетки порталов (не соседние).
  function findRoute(board) {
    var w = board.w, h = board.h, start = -1, goal = -1, i;
    for (i = 0; i < board.cells.length; i++) {
      if (board.cells[i].type === B.TYPES.START && start < 0) start = i;
      if (board.cells[i].type === B.TYPES.GOAL && goal < 0) goal = i;
    }
    if (start < 0 || goal < 0) return null;
    var pair = portalPair(board);

    var prev = [];
    for (i = 0; i < board.cells.length; i++) prev.push(-2); // -2 не посещена
    prev[start] = -1;
    var queue = [start], head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      if (cur === goal) break;
      var cx = cur % w, cy = (cur - cx) / w;
      var a = board.cells[cur];
      for (var k = 0; k < DIRS.length; k++) {
        var dir = DIRS[k];
        if (!(a.conn & dir.d)) continue;
        var nx = cx + dir.dx, ny = cy + dir.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var ni = ny * w + nx;
        if (prev[ni] !== -2) continue;
        var b = board.cells[ni];
        if (!B.isWalkable(b)) continue;
        if (!(b.conn & B.opposite(dir.d))) continue;
        prev[ni] = cur;
        queue.push(ni);
      }
      if (pair && (cur === pair[0] || cur === pair[1])) {
        var other = cur === pair[0] ? pair[1] : pair[0];
        if (prev[other] === -2) { prev[other] = cur; queue.push(other); }
      }
    }
    if (prev[goal] === -2) return null;
    var route = [];
    for (var p = goal; p !== -1; p = prev[p]) {
      route.push({ x: p % w, y: (p - (p % w)) / w });
    }
    route.reverse();
    return route;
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

  FW.Pathfinding = { findRoute: findRoute, isJump: isJump, routeUnits: routeUnits, locate: locate };
})(window.FW = window.FW || {});
