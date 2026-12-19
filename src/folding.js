// folding.js - складывание доски (чистые функции, без DOM).
// Кратко о правилах (полностью - docs/RULES.md):
//  * Ход { axis:'V'|'H', at:k, side } ; side - ДВИЖУЩАЯСЯ часть: V -> 'left'|'right', H -> 'top'|'bottom'.
//  * Линия V at=k лежит между столбцами k-1 и k; H at=k - между строками k-1 и k.
//  * Движущаяся часть не больше неподвижной. Клетка с координатой c ложится на 2k-1-c.
//  * Перенесённая клетка зеркалится (V: LEFT<->RIGHT, H: UP<->DOWN).
//  * Новая доска = только неподвижная часть, переиндексированная с 0.
//  * Использованная линия исчезает; линии той же оси в движущейся части исчезают, в неподвижной
//    сохраняются с пересчитанным at; линии другой оси не меняются.
//  * combine(a,b) - симметричная; правила K1-K4 (ключ/дверь), P1-P4 (портал), затем 1-9 сверху вниз
//    (start2/goal2 ведут себя как start/goal; см. RULES.md); INVALID -> null, и ход недопустим.
//  * Недопустимый ход возвращает null и не меняет состояние. Состояния неизменяемые.
(function (FW) {
  'use strict';
  var B = FW.Board;
  var T = B.TYPES;

  // старт/финиш любого из двух героев
  function isSG(t) { return t === T.START || t === T.GOAL || t === T.START2 || t === T.GOAL2; }
  function isKD(t) { return t === T.KEY || t === T.DOOR; }

  function union(a, b) { return a.conn | b.conn; }

  // Возвращает новую клетку (без булавки: pin ставит computeFold) или null (INVALID).
  // Симметрична: combine(a,b) и combine(b,a) дают одно и то же.
  function combine(a, b) {
    var ta = a.type, tb = b.type;
    var sg, other;

    // K1-K4: ключ и дверь (проверяются раньше портала и правил 1-9)
    if (isKD(ta) || isKD(tb)) {
      if (isSG(ta) || isSG(tb) || ta === T.PORTAL || tb === T.PORTAL) return null;   // K1
      if (isKD(ta) && isKD(tb) && ta !== tb) return null;                            // K1: key + door
      if (ta === T.OBSTACLE || tb === T.OBSTACLE) return B.makeCell(T.OBSTACLE, 0);  // K2
      if (ta === T.WATER || tb === T.WATER) return B.makeCell(T.WATER, 0);           // K3
      return B.makeCell(isKD(ta) ? ta : tb, union(a, b));                            // K4
    }

    // P1-P4: портал (проверяется раньше правил 1-9)
    if (ta === T.PORTAL || tb === T.PORTAL) {
      if (isSG(ta) || isSG(tb)) return null;                                    // P1
      if (ta === T.OBSTACLE || tb === T.OBSTACLE) return B.makeCell(T.OBSTACLE, 0); // P2
      if (ta === T.WATER || tb === T.WATER) return B.makeCell(T.WATER, 0);          // P3
      return B.makeCell(T.PORTAL, union(a, b));                                     // P4
    }

    // 1, 2: препятствие
    if (ta === T.OBSTACLE || tb === T.OBSTACLE) {
      if (isSG(ta) || isSG(tb)) return null;
      return B.makeCell(T.OBSTACLE, 0);
    }
    // 3: два разных типа из start/goal/start2/goal2
    if (isSG(ta) && isSG(tb) && ta !== tb) return null;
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

  // есть ли булавка в клетках движущейся части: координаты m0..m1-1 вдоль оси сгиба
  function movingPinned(board, axis, m0, m1) {
    for (var y = 0; y < board.h; y++) {
      for (var x = 0; x < board.w; x++) {
        var c = axis === 'V' ? x : y;
        if (c >= m0 && c < m1 && board.cells[y * board.w + x].pin) return true;
      }
    }
    return false;
  }

  // Ход недопустим именно из-за булавки: линия есть, размер допустим, но в движущейся части есть булавка.
  function blockedByPin(state, move) {
    if (!state || !move || !validSide(move.axis, move.side) || !hasLine(state.lines, move.axis, move.at)) return false;
    var board = state.board, k = move.at, size = move.axis === 'V' ? board.w : board.h;
    if (k < 1 || k > size - 1) return false;
    var first = (move.side === 'left' || move.side === 'top');
    var ms = first ? k : size - k;
    if (ms > size - ms) return false;
    var m0 = first ? 0 : k;
    return movingPinned(board, move.axis, m0, m0 + ms);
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

    if (movingPinned(board, axis, m0, m1)) return null; // булавка в движущейся части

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
          if (fixedCell.pin) result = B.makeCell(result.type, result.conn, true); // pin результата = pin неподвижной клетки
        } else {
          result = B.makeCell(fixedCell.type, fixedCell.conn, fixedCell.pin);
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

  // Почему сгиб недопустим. null - допустим; иначе { reason: 'size' | 'pin' | 'cover', cells: [{x,y}], types: [тип, тип] }.
  //  size: нет такой линии/стороны или движущаяся часть больше неподвижной (cells пуст);
  //  pin: cells = клетки с булавкой в движущейся части;
  //  cover: cells = [клетка неподвижной части, клетка движущейся части] первой несовместимой пары (герой/цель первыми).
  function explain(state, move) {
    if (computeFold(state, move) !== null) return null;
    var none = { reason: 'size', cells: [], types: [] };
    if (!state || !move || !validSide(move.axis, move.side) || !hasLine(state.lines, move.axis, move.at)) return none;
    var board = state.board, axis = move.axis, k = move.at;
    var size = axis === 'V' ? board.w : board.h;
    if (k < 1 || k > size - 1) return none;
    var movingFirst = (move.side === 'left' || move.side === 'top');
    var ms = movingFirst ? k : size - k;
    if (ms > size - ms) return none;
    var m0 = movingFirst ? 0 : k, m1 = m0 + ms, f0 = movingFirst ? k : 0, x, y;
    var pins = [];
    for (y = 0; y < board.h; y++) for (x = 0; x < board.w; x++) {
      var cc = axis === 'V' ? x : y;
      if (cc >= m0 && cc < m1 && board.cells[y * board.w + x].pin) pins.push({ x: x, y: y });
    }
    if (pins.length) return { reason: 'pin', cells: pins, types: pins.map(function (p) { return board.cells[p.y * board.w + p.x].type; }) };
    var best = null, bestHero = false;
    var fixedLen = size - ms;
    for (var ny = 0; ny < (axis === 'H' ? fixedLen : board.h); ny++) {
      for (var nx = 0; nx < (axis === 'V' ? fixedLen : board.w); nx++) {
        var ox = axis === 'V' ? nx + f0 : nx, oy = axis === 'H' ? ny + f0 : ny;
        var c2 = axis === 'V' ? ox : oy, partner = 2 * k - 1 - c2;
        if (partner < m0 || partner >= m1) continue;
        var px = axis === 'V' ? partner : ox, py = axis === 'H' ? partner : oy;
        var fc = B.cell(board, ox, oy), mc = mirrorCell(B.cell(board, px, py), axis);
        if (combine(fc, mc) !== null) continue;
        var hero = isSG(fc.type) || isSG(mc.type);
        if (!best || (hero && !bestHero)) {
          best = { reason: 'cover', cells: [{ x: ox, y: oy }, { x: px, y: py }], types: [fc.type, B.cell(board, px, py).type] };
          bestHero = hero;
        }
      }
    }
    return best || none;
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

  FW.Folding = { explain: explain, combine: combine, canFold: canFold, fold: fold, listMoves: listMoves, blockedByPin: blockedByPin };
})(window.FW = window.FW || {});
