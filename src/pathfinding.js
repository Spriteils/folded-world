// pathfinding.js - поиск маршрута start -> goal (BFS). Без DOM.
(function (FW) {
  'use strict';
  var B = FW.Board;

  var DIRS = [
    { d: B.UP, dx: 0, dy: -1 },
    { d: B.RIGHT, dx: 1, dy: 0 },
    { d: B.DOWN, dx: 0, dy: 1 },
    { d: B.LEFT, dx: -1, dy: 0 }
  ];

  // -> массив {x,y} от start до goal включительно, либо null
  function findRoute(board) {
    var w = board.w, h = board.h, start = -1, goal = -1, i;
    for (i = 0; i < board.cells.length; i++) {
      if (board.cells[i].type === B.TYPES.START && start < 0) start = i;
      if (board.cells[i].type === B.TYPES.GOAL && goal < 0) goal = i;
    }
    if (start < 0 || goal < 0) return null;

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
    }
    if (prev[goal] === -2) return null;
    var route = [];
    for (var p = goal; p !== -1; p = prev[p]) {
      route.push({ x: p % w, y: (p - (p % w)) / w });
    }
    route.reverse();
    return route;
  }

  FW.Pathfinding = { findRoute: findRoute };
})(window.FW = window.FW || {});
