// board.js - модель доски: направления, типы клеток, разбор карты, сериализация.
// Без DOM. Подробности: docs/RULES.md.
(function (FW) {
  'use strict';

  // Направления (битовая маска)
  var UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
  var ALL = UP | RIGHT | DOWN | LEFT;

  var TYPES = {
    EMPTY: 'empty', PATH: 'path', START: 'start', GOAL: 'goal',
    BRIDGE: 'bridge', WATER: 'water', OBSTACLE: 'obstacle'
  };

  function opposite(d) {
    if (d === UP) return DOWN;
    if (d === DOWN) return UP;
    if (d === LEFT) return RIGHT;
    if (d === RIGHT) return LEFT;
    return 0;
  }

  // Зеркало маски по вертикальной оси сгиба: LEFT <-> RIGHT
  function mirrorV(mask) {
    var m = mask & (UP | DOWN);
    if (mask & LEFT) m |= RIGHT;
    if (mask & RIGHT) m |= LEFT;
    return m;
  }

  // Зеркало маски по горизонтальной оси сгиба: UP <-> DOWN
  function mirrorH(mask) {
    var m = mask & (LEFT | RIGHT);
    if (mask & UP) m |= DOWN;
    if (mask & DOWN) m |= UP;
    return m;
  }

  function makeCell(type, conn) {
    return Object.freeze({ type: type, conn: conn | 0 });
  }

  function isWalkable(cell) {
    var t = cell.type;
    return t === TYPES.PATH || t === TYPES.START || t === TYPES.GOAL || t === TYPES.BRIDGE;
  }

  var SYMBOLS = {
    '.': [TYPES.EMPTY, 0],
    '#': [TYPES.OBSTACLE, 0],
    '~': [TYPES.WATER, 0],
    'S': [TYPES.START, ALL],
    'G': [TYPES.GOAL, ALL],
    '─': [TYPES.PATH, LEFT | RIGHT],        // horizontal line
    '│': [TYPES.PATH, UP | DOWN],           // vertical line
    '┌': [TYPES.PATH, RIGHT | DOWN],        // top-left corner
    '┐': [TYPES.PATH, LEFT | DOWN],         // top-right corner
    '└': [TYPES.PATH, UP | RIGHT],          // bottom-left corner
    '┘': [TYPES.PATH, UP | LEFT],           // bottom-right corner
    '├': [TYPES.PATH, UP | DOWN | RIGHT],   // T pointing right
    '┤': [TYPES.PATH, UP | DOWN | LEFT],    // T pointing left
    '┬': [TYPES.PATH, LEFT | RIGHT | DOWN], // T pointing down
    '┴': [TYPES.PATH, LEFT | RIGHT | UP],   // T pointing up
    '┼': [TYPES.PATH, ALL],                 // cross
    '=': [TYPES.BRIDGE, LEFT | RIGHT],
    '‖': [TYPES.BRIDGE, UP | DOWN]          // double vertical bar
  };

  // parseMap(['S─.#', ...]) -> { w, h, cells } ; cells[y*w+x]
  function parseMap(rows) {
    var h = rows.length;
    if (h === 0) throw new Error('parseMap: empty map');
    var w = rows[0].length;
    var cells = [];
    for (var y = 0; y < h; y++) {
      if (rows[y].length !== w) throw new Error('parseMap: row ' + y + ' has different length');
      for (var x = 0; x < w; x++) {
        var ch = rows[y].charAt(x);
        var def = SYMBOLS[ch];
        if (!def) throw new Error('parseMap: unknown symbol "' + ch + '" at ' + x + ',' + y);
        cells.push(makeCell(def[0], def[1]));
      }
    }
    return { w: w, h: h, cells: cells };
  }

  function cell(board, x, y) {
    if (x < 0 || y < 0 || x >= board.w || y >= board.h) return null;
    return board.cells[y * board.w + x];
  }

  function cloneBoard(board) {
    var cells = [];
    for (var i = 0; i < board.cells.length; i++) {
      cells.push(makeCell(board.cells[i].type, board.cells[i].conn));
    }
    return { w: board.w, h: board.h, cells: cells };
  }

  var TYPE_CODE = {
    empty: 'e', path: 'p', start: 's', goal: 'g', bridge: 'b', water: 'w', obstacle: 'o'
  };

  // Стабильная строка: "WxH:" + для каждой клетки код типа + hex маски
  function serialize(board) {
    var parts = [];
    for (var i = 0; i < board.cells.length; i++) {
      var c = board.cells[i];
      parts.push(TYPE_CODE[c.type] + c.conn.toString(16));
    }
    return board.w + 'x' + board.h + ':' + parts.join(',');
  }

  FW.Board = {
    UP: UP, RIGHT: RIGHT, DOWN: DOWN, LEFT: LEFT, ALL: ALL,
    TYPES: TYPES,
    opposite: opposite, mirrorV: mirrorV, mirrorH: mirrorH,
    makeCell: makeCell, isWalkable: isWalkable,
    parseMap: parseMap, cell: cell, cloneBoard: cloneBoard, serialize: serialize
  };
})(window.FW = window.FW || {});
