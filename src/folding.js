// folding.js - складывание доски (чистые функции, без DOM).
// Кратко о правилах (полностью - docs/RULES.md):
//  * Ход { axis:'V'|'H', at:k, side } ; side - ДВИЖУЩАЯСЯ часть: V -> 'left'|'right', H -> 'top'|'bottom'.
//  * Линия V at=k лежит между столбцами k-1 и k; H at=k - между строками k-1 и k.
//  * Движущаяся часть не больше неподвижной. Клетка с координатой c ложится на 2k-1-c.
//  * Перенесённая клетка зеркалится (V: LEFT<->RIGHT, H: UP<->DOWN).
//  * Новая доска = только неподвижная часть, переиндексированная с 0.
//  * Использованная линия исчезает; линии той же оси в движущейся части исчезают, в неподвижной
//    сохраняются с пересчитанным at; линии другой оси не меняются.
//  * combine(a,b) - 9 правил сверху вниз (см. RULES.md); INVALID -> null, и ход недопустим.
//  * Недопустимый ход возвращает null и не меняет состояние. Состояния неизменяемые.
(function (FW) {
  'use strict';
  var B = FW.Board;
  var T = B.TYPES;

  function isSG(t) { return t === T.START || t === T.GOAL; }

  function union(a, b) { return a.conn | b.conn; }

  // Возвращает новую клетку или null (INVALID)
  function combine(a, b) {
    var ta = a.type, tb = b.type;
    var sg, other;

    // 1, 2: препятствие
    if (ta === T.OBSTACLE || tb === T.OBSTACLE) {
      if (isSG(ta) || isSG(tb)) return null;
      return B.makeCell(T.OBSTACLE, 0);
    }
    // 3: start + goal
    if ((ta === T.START && tb === T.GOAL) || (ta === T.GOAL && tb === T.START)) return null;
    // 4: start/goal + water
    if ((isSG(ta) && tb === T.WATER) || (isSG(tb) && ta === T.WATER)) return null;
    // 5: start/goal
    if (isSG(ta) || isSG(tb)) {
      sg = isSG(ta) ? a : b;
      return B.makeCell(sg.type, union(a, b));
    }
    // 6: water + bridge
    if (ta === T.WATER && tb === T.BRIDGE) return B.makeCell(T.BRIDGE, b.conn);
    if (tb === T.WATER && ta === T.BRIDGE) return B.makeCell(T.BRIDGE, a.conn);
    // 7: water
    if (ta === T.WATER || tb === T.WATER) return B.makeCell(T.WATER, 0);
    // 8: bridge
    if (ta === T.BRIDGE || tb === T.BRIDGE) return B.makeCell(T.BRIDGE, union(a, b));
    // 9: path / empty
    other = union(a, b);
    return other === 0 ? B.makeCell(T.EMPTY, 0) : B.makeCell(T.PATH, other);
  }

  function hasLine(lines, axis, at) {
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].axis === axis && lines[i].at === at) return true;
    }
    return false;
  }

  function validSide(axis, side) {
    if (axis === 'V') return side === 'left' || side === 'right';
    if (axis === 'H') return side === 'top' || side === 'bottom';
    return false;
  }

  function mirrorCell(c, axis) {
    var m = axis === 'V' ? B.mirrorV(c.conn) : B.mirrorH(c.conn);
    return B.makeCell(c.type, m);
  }

  // Основная работа: возвращает { board, lines } или null.
  function computeFold(state, move) {
    if (!state || !move) return null;
    var axis = move.axis, k = move.at, side = move.side;
    if (!validSide(axis, side)) return null;
    if (!hasLine(state.lines, axis, k)) return null;

    var board = state.board;
    var size = axis === 'V' ? board.w : board.h;
    if (k < 1 || k > size - 1) return null;

    var movingFirst = (side === 'left' || side === 'top'); // движется часть с меньшими координатами
    var movingSize = movingFirst ? k : size - k;
    var fixedSize = size - movingSize;
    if (movingSize > fixedSize) return null;

    // диапазоны вдоль оси сгиба
    var f0 = movingFirst ? k : 0;           // начало неподвижной части
    var m0 = movingFirst ? 0 : k;           // начало движущейся части
    var m1 = m0 + movingSize;               // конец (не включительно)

    var newW = axis === 'V' ? fixedSize : board.w;
    var newH = axis === 'H' ? fixedSize : board.h;
    var cells = [];
    for (var ny = 0; ny < newH; ny++) {
      for (var nx = 0; nx < newW; nx++) {
        var ox = axis === 'V' ? nx + f0 : nx;
        var oy = axis === 'H' ? ny + f0 : ny;
        var fixedCell = B.cell(board, ox, oy);
        var c = axis === 'V' ? ox : oy;
        var partner = 2 * k - 1 - c;
        var result = fixedCell;
        if (partner >= m0 && partner < m1) {
          var movedCell = axis === 'V' ? B.cell(board, partner, oy) : B.cell(board, ox, partner);
          result = combine(fixedCell, mirrorCell(movedCell, axis));
          if (result === null) return null;
        } else {
          result = B.makeCell(fixedCell.type, fixedCell.conn);
        }
        cells.push(result);
      }
    }

    var lines = [];
    for (var i = 0; i < state.lines.length; i++) {
      var ln = state.lines[i];
      if (ln.axis !== axis) { lines.push({ axis: ln.axis, at: ln.at }); continue; }
      if (ln.at === k) continue;
      if (movingFirst) {
        if (ln.at > k) lines.push({ axis: ln.axis, at: ln.at - k });
      } else {
        if (ln.at < k) lines.push({ axis: ln.axis, at: ln.at });
      }
    }
    return { board: { w: newW, h: newH, cells: cells }, lines: lines };
  }

  function canFold(state, move) {
    return computeFold(state, move) !== null;
  }

  function fold(state, move) {
    var r = computeFold(state, move);
    if (r === null) return null;
    return {
      board: r.board,
      lines: r.lines,
      history: (state.history || []).concat([state]),
      folds: state.folds + 1
    };
  }

  // Все допустимые ходы: порядок - линии как в state.lines, сначала left/top, затем right/bottom
  function listMoves(state) {
    var moves = [];
    for (var i = 0; i < state.lines.length; i++) {
      var ln = state.lines[i];
      var sides = ln.axis === 'V' ? ['left', 'right'] : ['top', 'bottom'];
      for (var s = 0; s < sides.length; s++) {
        var mv = { axis: ln.axis, at: ln.at, side: sides[s] };
        if (canFold(state, mv)) moves.push(mv);
      }
    }
    return moves;
  }

  FW.Folding = { combine: combine, canFold: canFold, fold: fold, listMoves: listMoves };
})(window.FW = window.FW || {});
