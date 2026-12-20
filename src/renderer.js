// renderer.js - только рисование и геометрия для попаданий. Состояние не меняет.
// view = { cssW, cssH, cs, time, state, pos:{x,y}, selected, hoverMove, hint:{move,alpha}|null,
//          route:[{x,y}]|null, walk:{p}|null, foldAnim:{fromBoard,toBoard,move,p,reverse}|null }
// Свет во всей игре один: сверху-слева, тени вниз-вправо.
(function (FW) {
  'use strict';
  var B = FW.Board, T = B.TYPES;
  var TAU = Math.PI * 2;

  var TH = FW.Themes.get(0); // активная тема (задаётся в render)

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function ease(t) { return FW.Animations.easeInOutCubic(clamp(t, 0, 1)); }
  function margin(cs) { return cs * 0.14; }
  // толщина переднего торца листа: 14-18 px на обычных экранах, от 10 на маленьких
  function edgeTh(cs) { return clamp(Math.round(cs * 0.27), 10, 18); }

  // доска по центру; под ней торец листа и плавающий остров. Остров ужимается, если по высоте тесно (поле - нет)
  function centerPos(view, board) {
    var cs = view.cs, m = margin(cs), th = edgeTh(cs), bh = board.h * cs;
    var ih = clamp(view.cssH - 18 - (bh + 2 * m + th), cs * 0.35, cs * 1.35);
    var total = bh + 2 * m + th + ih;
    return { x: Math.round((view.cssW - board.w * cs) / 2), y: Math.round((view.cssH - total) / 2 + m) };
  }

  // размер клетки, при котором доска (с полями, торцом и островом) помещается в область
  function fitCs(board, cssW, cssH) {
    var byW = (cssW - 32) / (board.w + 0.3), byH = (cssH - 18) / (board.h + 0.95); // остров под доской ужимается до минимума у высоких досок
    var cap = Math.min(Math.floor(0.30 * Math.min(cssW, cssH)), 150);
    return Math.max(20, Math.floor(Math.min(byW, byH, cap)));
  }

  // параметры текущего кадра (мир и номер уровня для декора)
  var WORLD = 0, LEVEL_SEED = 1;

  function cellCenter(view, x, y) {
    return { x: view.pos.x + (x + 0.5) * view.cs, y: view.pos.y + (y + 0.5) * view.cs };
  }

  // ---------- цвет и случайность ----------
  var SHADE_CACHE = {};
  // a > 0 - к белому, a < 0 - к чёрному (только #rrggbb; всё остальное возвращается как есть)
  function shade(hex, a) {
    if (!hex || hex.charAt(0) !== '#' || hex.length !== 7) return hex;
    var key = hex + '|' + a;
    if (SHADE_CACHE[key]) return SHADE_CACHE[key];
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = a < 0 ? 0 : 255, k = Math.abs(a);
    r = Math.round(r + (t - r) * k); g = Math.round(g + (t - g) * k); b = Math.round(b + (t - b) * k);
    return (SHADE_CACHE[key] = 'rgb(' + r + ',' + g + ',' + b + ')');
  }
  function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function poly(ctx, pts, fill) {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath(); ctx.fill();
  }
  // мягкая тень предмета: вытянута вниз-вправо (свет сверху-слева)
  var NO_SHADOW = false;
  function softShadow(ctx, x, y, rx, ry, a) {
    if (NO_SHADOW) return;
    ctx.fillStyle = "rgba(25,15,5," + (a === undefined ? 0.2 : a) + ")";
    ctx.beginPath(); ctx.ellipse(x + rx * 0.38, y + ry * 0.35, rx * 1.05, ry, 0.12, 0, TAU); ctx.fill();
  }
  // ---------- плитки ----------
  var ROAD_REACH = "", REACH = null, REACHKEY = "";
  function drawRoad(ctx, mask, x, y, s, plaza) {
    var cx = x + s / 2, cy = y + s / 2;
    var EXT = 0;
    function halves(w, c1, c2) {
      var i, hw = w / 2;
      for (i = 0; i < 4; i++) {
        if (!(mask & dirs[i][0])) continue;
        var horiz = dirs[i][1] !== 0, x0 = horiz ? (dirs[i][1] > 0 ? cx : cx - s / 2) : 0;
        if (horiz) { ctx.fillStyle = c1; ctx.fillRect(x0, cy - hw, s / 2, hw); ctx.fillStyle = c2; ctx.fillRect(x0, cy, s / 2, hw); }
        else { var y0 = dirs[i][2] > 0 ? cy : cy - s / 2; ctx.fillStyle = c1; ctx.fillRect(cx - hw, y0, hw, s / 2); ctx.fillStyle = c2; ctx.fillRect(cx, y0, hw, s / 2); }
      }
      ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, hw, Math.PI * 0.75, Math.PI * 1.75); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, hw, Math.PI * 1.75, Math.PI * 2.75); ctx.closePath(); ctx.fill();
    }
    var dirs = [[B.UP, 0, -1], [B.RIGHT, 1, 0], [B.DOWN, 0, 1], [B.LEFT, -1, 0]];
    function pass(color, width) {
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'butt';
      ctx.beginPath();
      for (var i = 0; i < dirs.length; i++) {
        if (mask & dirs[i][0]) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + dirs[i][1] * (s / 2 + EXT), cy + dirs[i][2] * (s / 2 + EXT));
        }
      }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, width / 2, 0, TAU); ctx.fill();
    }
    if (TH.roadGlow) pass(TH.roadGlow, s * 0.66);
    if (ROAD_REACH) { // дорога, до которой герой доходит сейчас: цвет героя (лиса - насыщенный оранжевый, панда - бирюзовый/синий), тонкий белый контур; общая - оранжевый с одной стороны, бирюзовый с другой
      var rd = s * 0.05, tl = TH.reachB || "rgba(40,224,204,0.95)", on = "rgba(255,138,31,0.95)";
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip(); EXT = rd;
      pass("rgba(255,255,255,0.8)", s * (ROAD_REACH.length > 1 ? 0.82 : 0.86));
      if (ROAD_REACH.length > 1) {
        halves(s * 0.74, on, tl); // одна двухцветная обводка: верх/лево оранжевое, низ/право бирюзовое
      } else if (ROAD_REACH === "a") pass(on, s * 0.78);
      else pass(tl, s * 0.74);
      EXT = 0; ctx.restore();
    }
    ctx.save(); ctx.translate(0, Math.max(1.5, s * 0.035)); pass('rgba(0,0,0,0.20)', s * 0.52); ctx.restore();
    pass(TH.road[0], s * 0.50);
    pass(TH.road[1], s * 0.40);
    if (plaza) {
      ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.beginPath(); ctx.arc(cx, cy + Math.max(1.5, s * 0.035), s * 0.34, 0, TAU); ctx.fill();
      ctx.fillStyle = TH.road[0]; ctx.beginPath(); ctx.arc(cx, cy, s * 0.33, 0, TAU); ctx.fill();
      ctx.fillStyle = TH.road[1]; ctx.beginPath(); ctx.arc(cx, cy, s * 0.29, 0, TAU); ctx.fill();
    }
  }
  function drawWater(ctx, x, y, s, t) {
    var W = TH.water, i, j;
    ctx.fillStyle = W.fill; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = W.wave; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineCap = 'round';
    var rows = [0.3, 0.7];
    for (j = 0; j < rows.length; j++) {
      ctx.beginPath();
      for (i = 0; i <= 8; i++) {
        var px = x + s * 0.1 + (s * 0.8) * i / 8;
        var py = y + s * rows[j] + Math.sin(i * 1.1 + t * 2 + j * 2.5) * s * 0.035;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    if (W.style === 'floes') { // льдинки (статично)
      ctx.fillStyle = W.extra;
      ctx.beginPath(); ctx.moveTo(x + s * 0.18, y + s * 0.5); ctx.lineTo(x + s * 0.3, y + s * 0.44); ctx.lineTo(x + s * 0.4, y + s * 0.52); ctx.lineTo(x + s * 0.28, y + s * 0.58); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + s * 0.62, y + s * 0.16); ctx.lineTo(x + s * 0.74, y + s * 0.12); ctx.lineTo(x + s * 0.8, y + s * 0.2); ctx.lineTo(x + s * 0.68, y + s * 0.24); ctx.closePath(); ctx.fill();
    } else if (W.style === 'sparkle') { // искры
      ctx.fillStyle = W.extra;
      var sp = [[0.25, 0.5, 0.035], [0.7, 0.2, 0.03], [0.62, 0.82, 0.04]];
      for (i = 0; i < sp.length; i++) {
        var qx = x + s * sp[i][0], qy = y + s * sp[i][1], r = s * sp[i][2];
        ctx.beginPath(); ctx.moveTo(qx, qy - r * 2); ctx.lineTo(qx + r, qy); ctx.lineTo(qx, qy + r * 2); ctx.lineTo(qx - r, qy); ctx.closePath(); ctx.fill();
      }
    } else if (W.style === 'mist') { // облачная дымка над бездной (статично)
      ctx.fillStyle = W.extra; ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.ellipse(x + s * 0.28, y + s * 0.5, s * 0.17, s * 0.07, 0, 0, TAU); ctx.ellipse(x + s * 0.38, y + s * 0.46, s * 0.1, s * 0.06, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + s * 0.72, y + s * 0.2, s * 0.14, s * 0.05, 0, 0, TAU); ctx.ellipse(x + s * 0.78, y + s * 0.17, s * 0.08, s * 0.05, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + s * 0.6, y + s * 0.84, s * 0.15, s * 0.05, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (W.style === 'moonlake') { // тёмное озеро с отражением звёзд
      ctx.fillStyle = W.extra;
      var ml = [[0.22, 0.46, 0.03], [0.74, 0.16, 0.03], [0.66, 0.8, 0.04], [0.42, 0.14, 0.02]];
      for (i = 0; i < ml.length; i++) {
        var mx = x + s * ml[i][0], my = y + s * ml[i][1], mr = s * ml[i][2];
        ctx.beginPath(); ctx.moveTo(mx, my - mr * 2.4); ctx.lineTo(mx + mr * 0.7, my - mr * 0.7); ctx.lineTo(mx + mr * 2.4, my); ctx.lineTo(mx + mr * 0.7, my + mr * 0.7);
        ctx.lineTo(mx, my + mr * 2.4); ctx.lineTo(mx - mr * 0.7, my + mr * 0.7); ctx.lineTo(mx - mr * 2.4, my); ctx.lineTo(mx - mr * 0.7, my - mr * 0.7); ctx.closePath(); ctx.fill();
      }
    } else if (W.style === 'reef') { // пузырьки и косые лучи света (статично)
      ctx.strokeStyle = W.extra; ctx.lineWidth = Math.max(1, s * 0.022);
      var bb = [[0.26, 0.62, 0.07], [0.34, 0.4, 0.04], [0.7, 0.3, 0.06], [0.76, 0.7, 0.035]];
      for (i = 0; i < bb.length; i++) { ctx.beginPath(); ctx.arc(x + s * bb[i][0], y + s * bb[i][1], s * bb[i][2], 0, TAU); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(x + s * bb[i][0] - s * bb[i][2] * 0.35, y + s * bb[i][1] - s * bb[i][2] * 0.35, s * bb[i][2] * 0.2, 0, TAU); ctx.fill(); }
    } else if (W.style === 'lava') { // раскалённые прожилки и искры
      ctx.strokeStyle = W.extra; ctx.lineWidth = Math.max(1.5, s * 0.035); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x + s * 0.14, y + s * 0.46); ctx.lineTo(x + s * 0.3, y + s * 0.5); ctx.lineTo(x + s * 0.42, y + s * 0.42); ctx.moveTo(x + s * 0.58, y + s * 0.82); ctx.lineTo(x + s * 0.7, y + s * 0.74); ctx.lineTo(x + s * 0.86, y + s * 0.78); ctx.stroke();
      ctx.fillStyle = 'rgba(255,230,120,0.9)'; ctx.beginPath(); ctx.arc(x + s * 0.7, y + s * 0.2, s * 0.022, 0, TAU); ctx.arc(x + s * 0.2, y + s * 0.84, s * 0.016, 0, TAU); ctx.fill();
    } else if (W.style === 'pond') { // лепестки на воде
      ctx.fillStyle = W.extra;
      var pp = [[0.3, 0.5, 0.4], [0.7, 0.24, -0.5], [0.62, 0.8, 0.9], [0.4, 0.16, 0.1]];
      for (i = 0; i < pp.length; i++) { ctx.beginPath(); ctx.ellipse(x + s * pp[i][0], y + s * pp[i][1], s * 0.05, s * 0.028, pp[i][2], 0, TAU); ctx.fill(); }
    } else if (W.style === 'syrup') { // глянцевые блики шоколада
      ctx.fillStyle = W.extra; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.ellipse(x + s * 0.3, y + s * 0.5, s * 0.14, s * 0.05, -0.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + s * 0.72, y + s * 0.2, s * 0.1, s * 0.04, 0.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + s * 0.62, y + s * 0.82, s * 0.12, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (W.style === 'oasis') { // пальмовые листья на воде
      ctx.strokeStyle = W.extra; ctx.lineWidth = Math.max(2, s * 0.05);
      ctx.beginPath();
      ctx.moveTo(x + s * 0.72, y + s * 0.52); ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.42, x + s * 0.9, y + s * 0.46);
      ctx.moveTo(x + s * 0.72, y + s * 0.52); ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.62, x + s * 0.9, y + s * 0.6);
      ctx.stroke();
    }
  }

  // берег: тёмная кайма на краях водной клетки, граничащих с сушей
  function drawShore(ctx, board, cx, cy, x, y, s) {
    var d = [[0, -1, 0], [1, 0, 1], [0, 1, 2], [-1, 0, 3]], rim = Math.max(3, s * 0.13);
    ctx.fillStyle = TH.water.shore;
    for (var i = 0; i < 4; i++) {
      var n = B.cell(board, cx + d[i][0], cy + d[i][1]);
      if (!n || n.type === T.WATER || n.type === T.BRIDGE) continue;
      if (i === 0) ctx.fillRect(x, y, s, rim);
      else if (i === 1) ctx.fillRect(x + s - rim, y, rim, s);
      else if (i === 2) ctx.fillRect(x, y + s - rim, s, rim);
      else ctx.fillRect(x, y, rim, s);
      // светлая линия пены у кромки
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      if (i === 0) ctx.fillRect(x, y + rim, s, 1.5);
      else if (i === 1) ctx.fillRect(x + s - rim - 1.5, y, 1.5, s);
      else if (i === 2) ctx.fillRect(x, y + s - rim - 1.5, s, 1.5);
      else ctx.fillRect(x + rim, y, 1.5, s);
      ctx.fillStyle = TH.water.shore;
    }
  }

  function drawBridge(ctx, mask, x, y, s) {
    var cx = x + s / 2, cy = y + s / 2, hw = s * 0.27, n = 4;
    var BRG = { plank: "#c28a52", line: "#8a5a2e", edge: "#6b4423" }, bt = TH.bridge; if (bt) { BRG.plank = bt.plank; BRG.line = bt.line; BRG.edge = bt.edge; }
    function seg(rx, ry, rw, rh, horizontal) {
      ctx.fillStyle = BRG.plank; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = BRG.line; ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.beginPath();
      for (var i = 1; i < n; i++) {
        if (horizontal) { ctx.moveTo(rx + rw * i / n, ry); ctx.lineTo(rx + rw * i / n, ry + rh); }
        else { ctx.moveTo(rx, ry + rh * i / n); ctx.lineTo(rx + rw, ry + rh * i / n); }
      }
      ctx.stroke();
      ctx.strokeStyle = BRG.edge; ctx.lineWidth = Math.max(2, s * 0.045);
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(rx, ry); ctx.lineTo(rx + rw, ry); ctx.moveTo(rx, ry + rh); ctx.lineTo(rx + rw, ry + rh); }
      else { ctx.moveTo(rx, ry); ctx.lineTo(rx, ry + rh); ctx.moveTo(rx + rw, ry); ctx.lineTo(rx + rw, ry + rh); }
      ctx.stroke();
    }
    if (mask & B.LEFT) seg(x, cy - hw, s / 2, hw * 2, true);
    if (mask & B.RIGHT) seg(cx, cy - hw, s / 2, hw * 2, true);
    if (mask & B.UP) seg(cx - hw, y, hw * 2, s / 2, false);
    if (mask & B.DOWN) seg(cx - hw, cy, hw * 2, s / 2, false);
  }
  // ---------- объёмные предметы: светлая / средняя / тёмная грань, мягкая тень вниз-вправо ----------
  // огранённая "капля": шестиугольник из трёх граней (лево-светлая, право-тёмная, блик сверху-слева)
  function blob(ctx, cx, cy, rx, ry, base) {
    var p = [], i, a;
    for (i = 0; i < 6; i++) { a = -Math.PI / 2 + i * TAU / 6; p.push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); }
    poly(ctx, p, base);
    poly(ctx, [p[0], p[1], p[10], p[11], p[8], p[9], p[6], p[7]], shade(base, 0.16));
    poly(ctx, [p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7]], shade(base, -0.16));
    poly(ctx, [p[10], p[11], p[0], p[1], cx, cy], shade(base, 0.3));
    poly(ctx, [p[0], p[1], p[10], p[11], p[8], p[9], cx - rx * 0.2, cy + ry * 0.1], shade(base, 0.12));
  }
  // вертикальная призма: левая грань светлая, правая тёмная
  function column(ctx, x, b, w, h, base) {
    poly(ctx, [x - w, b, x - w, b - h, x, b - h, x, b], shade(base, 0.14));
    poly(ctx, [x, b, x, b - h, x + w, b - h, x + w, b], shade(base, -0.2));
  }

  // круглый клуб облака: плоские тона (светлый верх-лево, тёмный низ-право)
  function puffBall(ctx, x, y, r, base) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
    ctx.fillStyle = base; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.fillStyle = shade(base, -0.2); ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.5, r * 1.1, r * 0.8, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(base, 0.2); ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.7, r * 0.5, -0.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  var DECOR = {
    tree: function (ctx, px, b, s, c) {
      softShadow(ctx, px, b, s * 0.16, s * 0.045);
      column(ctx, px, b, s * 0.035, s * 0.2, c[0]);
      blob(ctx, px, b - s * 0.36, s * 0.17, s * 0.2, c[1]);
      blob(ctx, px - s * 0.05, b - s * 0.42, s * 0.09, s * 0.11, c[2]);
    },
    bush: function (ctx, px, b, s, c) {
      softShadow(ctx, px, b, s * 0.16, s * 0.04);
      blob(ctx, px + s * 0.05, b - s * 0.07, s * 0.1, s * 0.09, c[0]);
      blob(ctx, px - s * 0.04, b - s * 0.1, s * 0.13, s * 0.11, c[1]);
    },
    flowers: function (ctx, px, b, s, c) {
      for (var k = 0; k < 3; k++) {
        var fx = px + (k - 1) * s * 0.1, fy = b - s * 0.05 - (k % 2) * s * 0.04;
        ctx.strokeStyle = '#4f9a46'; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(fx, b); ctx.lineTo(fx, fy); ctx.stroke();
        ctx.fillStyle = c[k % c.length]; ctx.beginPath(); ctx.arc(fx, fy, s * 0.04, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(fx - s * 0.012, fy - s * 0.012, s * 0.014, 0, TAU); ctx.fill();
      }
    },
    house: function (ctx, px, b, s, c) { // домик: светлая передняя стена, тёмная боковая, двускатная крыша
      softShadow(ctx, px + s * 0.02, b, s * 0.2, s * 0.05, 0.24);
      var x = px - s * 0.03;
      poly(ctx, [x + s * 0.09, b, x + s * 0.2, b - s * 0.035, x + s * 0.2, b - s * 0.22, x + s * 0.09, b - s * 0.19], shade(c[0], -0.22));
      poly(ctx, [x - s * 0.15, b, x + s * 0.09, b, x + s * 0.09, b - s * 0.19, x - s * 0.15, b - s * 0.19], c[0]);
      poly(ctx, [x - s * 0.19, b - s * 0.17, x - s * 0.03, b - s * 0.42, x - s * 0.03, b - s * 0.17], shade(c[1], 0.14));
      poly(ctx, [x - s * 0.03, b - s * 0.42, x + s * 0.13, b - s * 0.17, x - s * 0.03, b - s * 0.17], c[1]);
      poly(ctx, [x - s * 0.03, b - s * 0.42, x + s * 0.13, b - s * 0.17, x + s * 0.24, b - s * 0.21, x + s * 0.08, b - s * 0.45], shade(c[1], -0.24));
      poly(ctx, [x - s * 0.1, b, x - s * 0.04, b, x - s * 0.04, b - s * 0.1, x - s * 0.1, b - s * 0.1], c[2]);
      poly(ctx, [x + s * 0.0, b - s * 0.07, x + s * 0.06, b - s * 0.07, x + s * 0.06, b - s * 0.13, x + s * 0.0, b - s * 0.13], '#9fd6f0');
    },
    coral: function (ctx, px, b, s, c) {
      softShadow(ctx, px + s * 0.03, b, s * 0.12, s * 0.03, 0.18);
      ctx.lineCap = 'round'; ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(2, s * 0.06);
      ctx.beginPath(); ctx.moveTo(px, b); ctx.lineTo(px, b - s * 0.18); ctx.moveTo(px, b - s * 0.1); ctx.lineTo(px - s * 0.1, b - s * 0.24); ctx.moveTo(px, b - s * 0.12); ctx.lineTo(px + s * 0.1, b - s * 0.26); ctx.stroke();
      ctx.strokeStyle = c[1]; ctx.lineWidth = Math.max(1, s * 0.022); ctx.beginPath(); ctx.moveTo(px - s * 0.015, b); ctx.lineTo(px - s * 0.015, b - s * 0.16); ctx.stroke();
    },
    bubbles: function (ctx, px, b, s, c) {
      var q = [[-0.06, -0.06, 0.05], [0.04, -0.14, 0.035], [0.1, -0.05, 0.03]], k;
      for (k = 0; k < 3; k++) { ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1, s * 0.016); ctx.beginPath(); ctx.arc(px + q[k][0] * s, b + q[k][1] * s, q[k][2] * s, 0, TAU); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.arc(px + q[k][0] * s - q[k][2] * s * 0.3, b + q[k][1] * s - q[k][2] * s * 0.3, q[k][2] * s * 0.22, 0, TAU); ctx.fill(); }
    },
    spire: function (ctx, px, b, s, c) { // базальтовый шип
      softShadow(ctx, px + s * 0.03, b, s * 0.1, s * 0.03, 0.2);
      poly(ctx, [px - s * 0.07, b, px - s * 0.01, b - s * 0.3, px + s * 0.0, b], shade(c[1], 0.05));
      poly(ctx, [px, b, px - s * 0.01, b - s * 0.3, px + s * 0.08, b], shade(c[0], -0.1));
      poly(ctx, [px + s * 0.07, b, px + s * 0.12, b - s * 0.14, px + s * 0.16, b], c[0]);
    },
    ember: function (ctx, px, b, s, c) { // тлеющая трещина с угольками
      var g = ctx.createRadialGradient(px, b - s * 0.03, 0, px, b - s * 0.03, s * 0.16);
      g.addColorStop(0, 'rgba(255,170,60,0.6)'); g.addColorStop(1, 'rgba(255,100,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, b - s * 0.03, s * 0.16, 0, TAU); ctx.fill();
      ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1.4, s * 0.025); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(px - s * 0.12, b - s * 0.02); ctx.lineTo(px - s * 0.04, b - s * 0.06); ctx.lineTo(px + s * 0.02, b - s * 0.01); ctx.lineTo(px + s * 0.12, b - s * 0.05); ctx.stroke();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px + s * 0.05, b - s * 0.12, s * 0.012, 0, TAU); ctx.arc(px - s * 0.07, b - s * 0.1, s * 0.009, 0, TAU); ctx.fill();
    },
    sakura: function (ctx, px, b, s, c) { // цветущая сакура: тонкий ствол, розовая крона
      softShadow(ctx, px + s * 0.04, b, s * 0.16, s * 0.04, 0.2);
      ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(2, s * 0.045); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, b); ctx.quadraticCurveTo(px - s * 0.03, b - s * 0.14, px + s * 0.02, b - s * 0.26); ctx.moveTo(px, b - s * 0.16); ctx.lineTo(px + s * 0.1, b - s * 0.26); ctx.stroke();
      blob(ctx, px - s * 0.08, b - s * 0.3, s * 0.12, s * 0.1, c[1]);
      blob(ctx, px + s * 0.1, b - s * 0.3, s * 0.11, s * 0.09, c[1]);
      blob(ctx, px + s * 0.01, b - s * 0.38, s * 0.13, s * 0.11, c[2]);
    },
    petals: function (ctx, px, b, s, c) {
      var q = [[-0.08, -0.03, 0.5], [0.0, -0.07, -0.4], [0.08, -0.02, 1.0], [-0.02, 0.01, 0.1], [0.12, -0.08, 0.7]], k;
      for (k = 0; k < q.length; k++) { ctx.fillStyle = c[k % c.length]; ctx.beginPath(); ctx.ellipse(px + q[k][0] * s, b + q[k][1] * s, s * 0.05, s * 0.028, q[k][2], 0, TAU); ctx.fill(); }
    },
    lollipop: function (ctx, px, b, s, c) {
      softShadow(ctx, px + s * 0.03, b, s * 0.08, s * 0.025, 0.18);
      ctx.strokeStyle = '#fff6e8'; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, b); ctx.lineTo(px, b - s * 0.26); ctx.stroke();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(px, b - s * 0.32, s * 0.09, 0, TAU); ctx.fill();
      ctx.strokeStyle = c[1]; ctx.lineWidth = Math.max(1.2, s * 0.025); ctx.beginPath(); ctx.arc(px, b - s * 0.32, s * 0.05, 0.4, 5.4); ctx.stroke();
    },
    gumdrop: function (ctx, px, b, s, c) {
      softShadow(ctx, px + s * 0.03, b, s * 0.1, s * 0.03, 0.2);
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.moveTo(px - s * 0.1, b); ctx.quadraticCurveTo(px - s * 0.1, b - s * 0.2, px, b - s * 0.2); ctx.quadraticCurveTo(px + s * 0.1, b - s * 0.2, px + s * 0.1, b); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(c[0], -0.2); ctx.beginPath(); ctx.moveTo(px + s * 0.04, b); ctx.quadraticCurveTo(px + s * 0.1, b - s * 0.1, px + s * 0.07, b - s * 0.15); ctx.quadraticCurveTo(px + s * 0.12, b - s * 0.08, px + s * 0.1, b); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(px - s * 0.04, b - s * 0.13, s * 0.025, s * 0.04, -0.5, 0, TAU); ctx.fill();
    },
    sprinkles: function (ctx, px, b, s, c) {
      var q = [[-0.1, -0.04, 0.5], [-0.02, -0.09, -0.6], [0.06, -0.03, 1.2], [0.11, -0.1, 0.2], [-0.07, 0.02, 0.9]], k;
      ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1.5, s * 0.022);
      for (k = 0; k < q.length; k++) { ctx.strokeStyle = c[k % c.length]; ctx.beginPath(); ctx.moveTo(px + q[k][0] * s - Math.cos(q[k][2]) * s * 0.025, b + q[k][1] * s - Math.sin(q[k][2]) * s * 0.025); ctx.lineTo(px + q[k][0] * s + Math.cos(q[k][2]) * s * 0.025, b + q[k][1] * s + Math.sin(q[k][2]) * s * 0.025); ctx.stroke(); }
    },
    tuft: function (ctx, px, b, s, c) {
      ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1.2, s * 0.025); ctx.lineCap = 'round';
      ctx.beginPath();
      for (var k = -1; k <= 1; k++) { ctx.moveTo(px + k * s * 0.04, b); ctx.lineTo(px + k * s * 0.08, b - s * 0.1); }
      ctx.stroke();
    },
    cactus: function (ctx, px, b, s, c) {
      softShadow(ctx, px, b, s * 0.13, s * 0.04);
      var w = s * 0.075;
      function limb(x0, y0, x1, y1, x2, y2) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = shade(c[0], -0.22); ctx.lineWidth = w * 2;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); if (x2 !== undefined) ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = c[0]; ctx.lineWidth = w * 1.45;
        ctx.beginPath(); ctx.moveTo(x0 - w * 0.2, y0); ctx.lineTo(x1 - w * 0.2, y1); if (x2 !== undefined) ctx.lineTo(x2 - w * 0.2, y2); ctx.stroke();
        ctx.strokeStyle = shade(c[1], 0.2); ctx.lineWidth = Math.max(1, w * 0.35);
        ctx.beginPath(); ctx.moveTo(x0 - w * 0.55, y0 - w * 0.2); ctx.lineTo(x1 - w * 0.55, y1 + w * 0.3); ctx.stroke();
      }
      limb(px - s * 0.12, b - s * 0.2, px - s * 0.12, b - s * 0.3, px - s * 0.12, b - s * 0.34);
      limb(px + s * 0.12, b - s * 0.14, px + s * 0.12, b - s * 0.26, px + s * 0.12, b - s * 0.3);
      ctx.strokeStyle = shade(c[0], -0.22); ctx.lineWidth = w * 1.4;
      ctx.beginPath(); ctx.moveTo(px - s * 0.12, b - s * 0.2); ctx.lineTo(px, b - s * 0.2); ctx.moveTo(px + s * 0.12, b - s * 0.14); ctx.lineTo(px, b - s * 0.14); ctx.stroke();
      limb(px, b - s * 0.04, px, b - s * 0.46);
      ctx.fillStyle = c[2]; ctx.beginPath(); ctx.arc(px - s * 0.01, b - s * 0.5, s * 0.032, 0, TAU); ctx.fill();
    },
    pebbles: function (ctx, px, b, s, c) {
      function pebble(x, y, w, col) {
        poly(ctx, [x - w, y, x - w * 0.6, y - w * 0.7, x + w * 0.4, y - w * 0.8, x + w, y], shade(col, 0.12));
        poly(ctx, [x + w * 0.4, y - w * 0.8, x + w, y, x - w * 0.2, y + w * 0.12, x - w * 0.1, y - w * 0.3], shade(col, -0.18));
      }
      softShadow(ctx, px + s * 0.03, b, s * 0.14, s * 0.035, 0.16);
      pebble(px - s * 0.04, b, s * 0.075, c[0]); pebble(px + s * 0.09, b + s * 0.02, s * 0.05, c[1]); pebble(px - s * 0.11, b + s * 0.025, s * 0.04, c[1]);
    },
    ivy: function (ctx, px, b, s, c) { // плоские листики плюща на камне
      var k, lx = [-0.1, -0.03, 0.05, 0.11, 0.0], ly = [-0.02, -0.07, -0.03, -0.09, -0.13];
      for (k = 0; k < 5; k++) poly(ctx, [px + s * lx[k], b + s * ly[k], px + s * (lx[k] + 0.05), b + s * (ly[k] - 0.03), px + s * (lx[k] + 0.09), b + s * ly[k], px + s * (lx[k] + 0.05), b + s * (ly[k] + 0.04)], k % 2 ? c[1] : c[0]);
    },
    crack: function (ctx, px, b, s, c) { // мелкие трещины
      ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(px - s * 0.12, b - s * 0.08); ctx.lineTo(px - s * 0.03, b - s * 0.04); ctx.lineTo(px + s * 0.02, b - s * 0.11); ctx.lineTo(px + s * 0.1, b - s * 0.06);
      ctx.moveTo(px - s * 0.03, b - s * 0.04); ctx.lineTo(px - s * 0.02, b + s * 0.02); ctx.stroke();
    },
    tower: function (ctx, px, b, s, c) { // башенка: каменный ствол с зубцами и острой крышей
      s *= 1.2;
      softShadow(ctx, px + s * 0.03, b, s * 0.18, s * 0.045, 0.24);
      poly(ctx, [px - s * 0.09, b, px - s * 0.09, b - s * 0.36, px, b - s * 0.36, px, b], shade(c[0], 0.08));
      poly(ctx, [px, b, px, b - s * 0.36, px + s * 0.09, b - s * 0.36, px + s * 0.09, b], shade(c[0], -0.2));
      poly(ctx, [px - s * 0.11, b - s * 0.36, px + s * 0.11, b - s * 0.36, px + s * 0.11, b - s * 0.4, px - s * 0.11, b - s * 0.4], c[1]);
      poly(ctx, [px - s * 0.12, b - s * 0.4, px, b - s * 0.62, px, b - s * 0.4], shade(c[2], 0.12));
      poly(ctx, [px, b - s * 0.4, px, b - s * 0.62, px + s * 0.12, b - s * 0.4], shade(c[2], -0.2));
      poly(ctx, [px - s * 0.02, b - s * 0.24, px + s * 0.02, b - s * 0.24, px + s * 0.02, b - s * 0.3, px - s * 0.02, b - s * 0.3], '#3b2a20');
      ctx.strokeStyle = '#4a3322'; ctx.lineWidth = Math.max(1, s * 0.022); ctx.lineCap = 'round'; // знамя на шпиле
      ctx.beginPath(); ctx.moveTo(px, b - s * 0.62); ctx.lineTo(px, b - s * 0.8); ctx.stroke();
      poly(ctx, [px, b - s * 0.8, px + s * 0.16, b - s * 0.75, px, b - s * 0.69], '#d9403a');
      poly(ctx, [px, b - s * 0.8, px + s * 0.16, b - s * 0.75, px + s * 0.1, b - s * 0.755, px, b - s * 0.76], '#ffcf4a');
      poly(ctx, [px - s * 0.09, b, px - s * 0.09, b - s * 0.14, px - s * 0.04, b - s * 0.1, px - s * 0.03, b - s * 0.18, px + s * 0.02, b - s * 0.06, px + s * 0.0, b], '#5f9a45'); // плющ
      poly(ctx, [px + s * 0.09, b, px + s * 0.09, b - s * 0.22, px + s * 0.05, b - s * 0.16, px + s * 0.04, b - s * 0.08, px + s * 0.01, b], '#4d8a3c');
    },
    banner: function (ctx, px, b, s, c) { // знамя на древке
      softShadow(ctx, px + s * 0.03, b, s * 0.07, s * 0.022, 0.2);
      ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, b); ctx.lineTo(px, b - s * 0.55); ctx.stroke();
      poly(ctx, [px, b - s * 0.54, px + s * 0.2, b - s * 0.54, px + s * 0.2, b - s * 0.3, px + s * 0.1, b - s * 0.36, px, b - s * 0.3], c[1]);
      poly(ctx, [px, b - s * 0.54, px + s * 0.2, b - s * 0.54, px + s * 0.2, b - s * 0.5, px, b - s * 0.5], c[2]);
    },
    lantern: function (ctx, px, b, s, c) { // бумажный фонарик на столбике, тёплое свечение
      softShadow(ctx, px + s * 0.03, b, s * 0.09, s * 0.025, 0.2);
      var g = ctx.createRadialGradient(px, b - s * 0.36, s * 0.02, px, b - s * 0.36, s * 0.26);
      g.addColorStop(0, 'rgba(255,214,120,0.55)'); g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, b - s * 0.36, s * 0.26, 0, TAU); ctx.fill();
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, b); ctx.lineTo(px, b - s * 0.46); ctx.stroke();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, b - s * 0.32, s * 0.1, s * 0.13, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px - s * 0.025, b - s * 0.34, s * 0.05, s * 0.08, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[2]; ctx.fillRect(px - s * 0.05, b - s * 0.46, s * 0.1, s * 0.03); ctx.fillRect(px - s * 0.04, b - s * 0.2, s * 0.08, s * 0.025);
    },
    roof: function (ctx, px, b, s, c) { // крыша-домик: стена, двускатная черепичная крыша, светящееся окошко
      softShadow(ctx, px + s * 0.03, b, s * 0.2, s * 0.045, 0.24);
      poly(ctx, [px - s * 0.14, b, px - s * 0.14, b - s * 0.2, px + s * 0.14, b - s * 0.2, px + s * 0.14, b], c[0]);
      poly(ctx, [px + s * 0.02, b, px + s * 0.02, b - s * 0.2, px + s * 0.14, b - s * 0.2, px + s * 0.14, b], shade(c[0], -0.18));
      poly(ctx, [px - s * 0.18, b - s * 0.2, px, b - s * 0.4, px, b - s * 0.2], shade(c[1], 0.12));
      poly(ctx, [px, b - s * 0.4, px + s * 0.18, b - s * 0.2, px, b - s * 0.2], shade(c[1], -0.16));
      poly(ctx, [px - s * 0.06, b - s * 0.14, px - s * 0.01, b - s * 0.14, px - s * 0.01, b - s * 0.07, px - s * 0.06, b - s * 0.07], c[2]);
    },
    ruin: function (ctx, px, b, s, c) { // обломок колонны
      softShadow(ctx, px + s * 0.03, b, s * 0.2, s * 0.05, 0.24);
      column(ctx, px - s * 0.03, b, s * 0.075, s * 0.34, c[0]);
      poly(ctx, [px - s * 0.11, b - s * 0.34, px - s * 0.03, b - s * 0.4, px + s * 0.05, b - s * 0.37, px + s * 0.05, b - s * 0.31, px - s * 0.03, b - s * 0.34, px - s * 0.11, b - s * 0.3], shade(c[0], 0.2));
      poly(ctx, [px - s * 0.13, b - s * 0.04, px - s * 0.13, b, px + s * 0.1, b, px + s * 0.1, b - s * 0.05], shade(c[1], 0.1));
      column(ctx, px + s * 0.14, b + s * 0.01, s * 0.05, s * 0.12, c[1]);
    },
    shard: function (ctx, px, b, s, c) { // черепок
      poly(ctx, [px - s * 0.09, b, px - s * 0.04, b - s * 0.11, px + s * 0.08, b - s * 0.04, px + s * 0.06, b], c[1]);
      poly(ctx, [px - s * 0.04, b - s * 0.11, px + s * 0.08, b - s * 0.04, px + s * 0.0, b - s * 0.02], shade(c[0], -0.2));
    },
    fir: function (ctx, px, b, s, c) { // заснеженная ёлка, высота ~0.62 клетки
      softShadow(ctx, px, b, s * 0.16, s * 0.045);
      column(ctx, px, b, s * 0.03, s * 0.1, c[2]);
      for (var k = 0; k < 3; k++) {
        var w = s * (0.19 - k * 0.04), top = b - s * (0.08 + k * 0.17), h = s * 0.26;
        poly(ctx, [px - w, top, px, top - h, px, top], shade(c[0], 0.12));
        poly(ctx, [px, top - h, px + w, top, px, top], shade(c[0], -0.2));
        poly(ctx, [px - w * 0.6, top - h * 0.4, px, top - h, px + w * 0.6, top - h * 0.4, px + w * 0.2, top - h * 0.3, px - w * 0.1, top - h * 0.38], c[1]);
      }
    },
    drift: function (ctx, px, b, s, c) { // сугроб
      ctx.fillStyle = shade(c[1], -0.08); ctx.beginPath(); ctx.ellipse(px + s * 0.03, b - s * 0.02, s * 0.2, s * 0.07, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px - s * 0.02, b - s * 0.03, s * 0.16, s * 0.07, 0, Math.PI, TAU); ctx.fill();
    },
    crystal: function (ctx, px, b, s, c) { // ледяные кристаллы
      var xs = [-0.09, 0.01, 0.1], hs = [0.22, 0.36, 0.16];
      softShadow(ctx, px, b, s * 0.17, s * 0.04, 0.16);
      for (var k = 0; k < 3; k++) {
        var x = px + xs[k] * s, h = hs[k] * s, w = s * 0.055;
        poly(ctx, [x - w, b, x - w, b - h * 0.75, x, b - h, x, b], shade(c[0], 0.18));
        poly(ctx, [x, b, x, b - h, x + w, b - h * 0.75, x + w, b], shade(c[0], -0.2));
        poly(ctx, [x - w, b - h * 0.75, x, b - h, x - w * 0.1, b - h * 0.7], c[1]);
      }
    },
    glowshroom: function (ctx, px, b, s, c) { // светящийся гриб
      var g = ctx.createRadialGradient(px, b - s * 0.1, 1, px, b - s * 0.1, s * 0.26);
      g.addColorStop(0, 'rgba(120,255,230,0.4)'); g.addColorStop(1, 'rgba(120,255,230,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, b - s * 0.1, s * 0.26, 0, TAU); ctx.fill();
      softShadow(ctx, px, b, s * 0.1, s * 0.03, 0.2);
      column(ctx, px, b, s * 0.025, s * 0.14, c[2]);
      blob(ctx, px, b - s * 0.2, s * 0.13, s * 0.11, c[0]);
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px - s * 0.04, b - s * 0.22, s * 0.018, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(px + s * 0.05, b - s * 0.19, s * 0.014, 0, TAU); ctx.fill();
    },
    glowflower: function (ctx, px, b, s, c) {
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.2, s * 0.025); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, b); ctx.lineTo(px, b - s * 0.14); ctx.stroke();
      var fy = b - s * 0.17;
      var g = ctx.createRadialGradient(px, fy, 1, px, fy, s * 0.2);
      g.addColorStop(0, 'rgba(255,170,240,0.45)'); g.addColorStop(1, 'rgba(255,170,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, fy, s * 0.2, 0, TAU); ctx.fill();
      for (var k = 0; k < 5; k++) {
        var a = k * TAU / 5 - Math.PI / 2;
        ctx.fillStyle = k < 3 ? c[0] : shade(c[0], -0.15);
        ctx.beginPath(); ctx.arc(px + Math.cos(a) * s * 0.055, fy + Math.sin(a) * s * 0.055, s * 0.04, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px, fy, s * 0.032, 0, TAU); ctx.fill();
    },
    menhir: function (ctx, px, b, s, c) { // камень с руной
      softShadow(ctx, px + s * 0.02, b, s * 0.14, s * 0.04, 0.26);
      poly(ctx, [px - s * 0.11, b, px - s * 0.09, b - s * 0.36, px - s * 0.0, b - s * 0.46, px - s * 0.0, b], shade(c[0], 0.1));
      poly(ctx, [px, b, px, b - s * 0.46, px + s * 0.09, b - s * 0.34, px + s * 0.12, b - s * 0.02], shade(c[0], -0.24));
      poly(ctx, [px - s * 0.09, b - s * 0.36, px, b - s * 0.46, px + s * 0.09, b - s * 0.34, px, b - s * 0.3], shade(c[1], 0.2));
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.2, s * 0.025); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(px - s * 0.03, b - s * 0.26); ctx.lineTo(px + s * 0.03, b - s * 0.19); ctx.lineTo(px - s * 0.03, b - s * 0.14); ctx.lineTo(px + s * 0.03, b - s * 0.07); ctx.stroke();
    },
    puff: function (ctx, px, b, s, c) { // облачко
      softShadow(ctx, px + s * 0.03, b, s * 0.2, s * 0.04, 0.12);
      var pr = s * 0.1, pth = function (dx, dy) { // одно тело: три клуба и плоское основание, один контур
        ctx.beginPath(); ctx.moveTo(px - s * 0.17 + dx, b + dy);
        ctx.arc(px - s * 0.15 + dx, b - pr * 0.9 + dy, pr * 0.9, Math.PI / 2, Math.PI * 1.5, false);
        ctx.arc(px - s * 0.01 + dx, b - pr * 1.75 + dy, pr * 1.2, Math.PI * 1.15, Math.PI * 1.85, false);
        ctx.arc(px + s * 0.15 + dx, b - pr * 0.9 + dy, pr * 0.9, Math.PI * 1.5, Math.PI / 2, false);
        ctx.closePath();
      };
      pth(0, 0); ctx.fillStyle = '#f6dbe6'; ctx.strokeStyle = '#f6dbe6'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.fill(); ctx.stroke();
      ctx.save(); pth(0, 0); ctx.clip(); pth(-s * 0.012, -s * 0.03); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    },
    balloon: function (ctx, px, b, s, c) { // воздушный шар
      softShadow(ctx, px, b, s * 0.07, s * 0.025, 0.16);
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1, s * 0.016);
      ctx.beginPath(); ctx.moveTo(px - s * 0.06, b - s * 0.3); ctx.lineTo(px - s * 0.03, b - s * 0.1); ctx.moveTo(px + s * 0.06, b - s * 0.3); ctx.lineTo(px + s * 0.03, b - s * 0.1); ctx.stroke();
      poly(ctx, [px - s * 0.04, b - s * 0.1, px + s * 0.04, b - s * 0.1, px + s * 0.04, b - s * 0.04, px - s * 0.04, b - s * 0.04], c[2]);
      ctx.fillStyle = shade(c[0], -0.14); ctx.beginPath(); ctx.ellipse(px, b - s * 0.42, s * 0.12, s * 0.15, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px - s * 0.012, b - s * 0.43, s * 0.1, s * 0.14, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px, b - s * 0.42, s * 0.035, s * 0.14, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(px - s * 0.05, b - s * 0.5, s * 0.025, s * 0.045, 0.5, 0, TAU); ctx.fill();
    },
    sunspark: function (ctx, px, b, s, c) { // четырёхлучевая искра
      var r = s * 0.075, py = b - s * 0.1;
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.moveTo(px, py - r * 1.9); ctx.lineTo(px + r * 0.35, py - r * 0.35); ctx.lineTo(px + r * 1.9, py); ctx.lineTo(px + r * 0.35, py + r * 0.35);
      ctx.lineTo(px, py + r * 1.9); ctx.lineTo(px - r * 0.35, py + r * 0.35); ctx.lineTo(px - r * 1.9, py); ctx.lineTo(px - r * 0.35, py - r * 0.35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px, py, r * 0.4, 0, TAU); ctx.fill();
    },
    crater: function (ctx, px, b, s, c) { // кратер
      var py = b - s * 0.03;
      ctx.fillStyle = shade(c[1], 0.15); ctx.beginPath(); ctx.ellipse(px, py + s * 0.012, s * 0.17, s * 0.085, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, py + s * 0.02, s * 0.14, s * 0.065, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = shade(c[0], -0.3); ctx.beginPath(); ctx.ellipse(px + s * 0.02, py + s * 0.03, s * 0.1, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.012, s * 0.17, s * 0.085, 0, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
    },
    starspark: function (ctx, px, b, s, c) { // далёкая звёздочка
      var r = s * 0.05, py = b - s * 0.14;
      var g = ctx.createRadialGradient(px, py, 1, px, py, s * 0.16);
      g.addColorStop(0, 'rgba(160,255,240,0.4)'); g.addColorStop(1, 'rgba(160,255,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, s * 0.16, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.moveTo(px, py - r * 2.2); ctx.lineTo(px + r * 0.4, py - r * 0.4); ctx.lineTo(px + r * 2.2, py); ctx.lineTo(px + r * 0.4, py + r * 0.4);
      ctx.lineTo(px, py + r * 2.2); ctx.lineTo(px - r * 0.4, py + r * 0.4); ctx.lineTo(px - r * 2.2, py); ctx.lineTo(px - r * 0.4, py - r * 0.4); ctx.closePath(); ctx.fill();
    }
  };

  // ---------- препятствия (стиль из темы): заметно крупнее и тяжелее декора, три грани, жёсткая тень ----------
  var OBS_V = 0; // вариант препятствия по координатам клетки
  var OBSTACLES = {
    wall: function (ctx, cx, cy, s, c) { // обломок крепостной стены: кладка с проломом и зубцом
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.02, b, s * 0.4, s * 0.09, 0.3);
      function P(pts, col) { var q = []; for (var i = 0; i < pts.length; i += 2) q.push(cx + pts[i] * s, b + pts[i + 1] * s); poly(ctx, q, col); }
      P([-0.42, 0, -0.42, -0.5, -0.3, -0.5, -0.3, -0.62, -0.12, -0.62, -0.12, -0.5, 0.0, -0.36, 0.12, -0.46, 0.22, -0.3, 0.42, -0.3, 0.42, 0], c[0]);
      P([-0.42, 0, -0.42, -0.5, -0.3, -0.5, -0.3, -0.62, -0.12, -0.62, -0.12, -0.5, -0.12, 0], shade(c[1], 0.04));
      P([-0.3, -0.62, -0.12, -0.62, -0.12, -0.5, -0.3, -0.5], shade(c[1], 0.2));
      P([0.22, -0.3, 0.42, -0.3, 0.42, 0, 0.22, 0], shade(c[0], -0.2));
      ctx.strokeStyle = 'rgba(40,25,15,0.4)'; ctx.lineWidth = Math.max(1, s * 0.022); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 0.42 * s, b - 0.18 * s); ctx.lineTo(cx - 0.12 * s, b - 0.18 * s); ctx.moveTo(cx - 0.42 * s, b - 0.34 * s); ctx.lineTo(cx - 0.12 * s, b - 0.34 * s);
      ctx.moveTo(cx - 0.27 * s, b - 0.18 * s); ctx.lineTo(cx - 0.27 * s, b - 0.34 * s); ctx.moveTo(cx - 0.2 * s, b); ctx.lineTo(cx - 0.2 * s, b - 0.18 * s);
      ctx.moveTo(cx + 0.22 * s, b - 0.15 * s); ctx.lineTo(cx + 0.42 * s, b - 0.15 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 0.42 * s, b); ctx.lineTo(cx - 0.42 * s, b - 0.5 * s); ctx.lineTo(cx - 0.3 * s, b - 0.5 * s); ctx.lineTo(cx - 0.3 * s, b - 0.62 * s); ctx.lineTo(cx - 0.12 * s, b - 0.62 * s);
      ctx.lineTo(cx - 0.12 * s, b - 0.5 * s); ctx.lineTo(cx, b - 0.36 * s); ctx.lineTo(cx + 0.12 * s, b - 0.46 * s); ctx.lineTo(cx + 0.22 * s, b - 0.3 * s); ctx.lineTo(cx + 0.42 * s, b - 0.3 * s); ctx.lineTo(cx + 0.42 * s, b); ctx.closePath(); ctx.stroke();
    },
    lamphouse: function (ctx, cx, cy, s, c) { // цельный домик: стены, черепичная крыша, тёплые окна, фонарик у двери; 3 варианта по координатам клетки
      var v = OBS_V, b = cy + s * 0.42, i, outl = ctx.shadowOffsetX !== 0 || ctx.shadowOffsetY !== 0;
      softShadow(ctx, cx + s * 0.02, b, s * 0.4, s * 0.09, 0.3);
      function P(pts, col, dx) { var q = []; for (var k = 0; k < pts.length; k += 2) q.push(cx + (pts[k] + (dx || 0)) * s, b + pts[k + 1] * s); poly(ctx, q, col); }
      var hw = [0.33, 0.29, 0.35][v], wh = [0.36, 0.5, 0.3][v], rh = [0.3, 0.24, 0.34][v], ov = 0.06, dx = [-0.03, 0.04, 0][v];
      P([-hw, 0, -hw, -wh, hw, -wh, hw, 0], c[0]); // стена
      P([hw * 0.45, 0, hw * 0.45, -wh, hw, -wh, hw, 0], shade(c[0], -0.16)); // тень справа
      P([-hw, 0, -hw, -0.05, hw, -0.05, hw, 0], shade(c[0], -0.12)); // цоколь
      // крыша: левый скат светлый, правый тёмный, свес
      P([-hw - ov, -wh + 0.02, 0, -wh - rh, 0, -wh + 0.02], c[1]);
      P([0, -wh + 0.02, 0, -wh - rh, hw + ov, -wh + 0.02], shade(c[1], -0.22));
      P([-hw - ov, -wh + 0.02, hw + ov, -wh + 0.02, hw + ov * 0.7, -wh + 0.07, -hw - ov * 0.7, -wh + 0.07], shade(c[1], -0.4));
      P([-hw - ov, -wh + 0.02, 0, -wh - rh, 0, -wh - rh + 0.03, -hw - ov + 0.04, -wh + 0.02], shade(c[1], 0.3)); // блик по коньку
      if (s > 40) { // черепица: короткие чёрточки
        ctx.strokeStyle = shade(c[1], -0.35); ctx.lineWidth = Math.max(1, s * 0.016); ctx.lineCap = 'round'; ctx.beginPath();
        for (i = 1; i <= 2; i++) { var yy = -wh - rh * (i / 3.2) + 0.02, hh = (hw + ov) * (1 - i / 3.2); ctx.moveTo(cx - hh * s, b + yy * s); ctx.lineTo(cx + hh * s, b + yy * s); }
        ctx.stroke();
      }
      // окна
      function win(wx, wy, ww, wh2) {
        if (!outl) { var g = ctx.createRadialGradient(cx + wx * s, b + (wy + wh2 / 2) * s, 0, cx + wx * s, b + (wy + wh2 / 2) * s, s * 0.26); g.addColorStop(0, 'rgba(255,214,120,0.45)'); g.addColorStop(1, 'rgba(255,214,120,0)'); ctx.fillStyle = g; ctx.fillRect(cx + wx * s - s * 0.26, b + wy * s - s * 0.2, s * 0.52, s * 0.6); }
        var gg = ctx.createLinearGradient(0, b + wy * s, 0, b + (wy + wh2) * s); gg.addColorStop(0, '#fff3c4'); gg.addColorStop(1, c[2]);
        ctx.fillStyle = gg; ctx.fillRect(cx + (wx - ww / 2) * s, b + wy * s, ww * s, wh2 * s);
        ctx.strokeStyle = '#6a4a3a'; ctx.lineWidth = Math.max(1, s * 0.022); ctx.strokeRect(cx + (wx - ww / 2) * s, b + wy * s, ww * s, wh2 * s);
        ctx.beginPath(); ctx.moveTo(cx + wx * s, b + wy * s); ctx.lineTo(cx + wx * s, b + (wy + wh2) * s); ctx.stroke();
      }
      if (v === 0) { win(-0.17, -0.27, 0.12, 0.13); win(0.2, -0.27, 0.12, 0.13); }
      else if (v === 1) { win(-0.1, -0.42, 0.13, 0.14); win(-0.1, -0.2, 0.13, 0.13); }
      else { win(-0.16, -0.22, 0.11, 0.12); win(0.2, -0.22, 0.11, 0.12); }
      // дверь и фонарик
      var dxr = v === 1 ? 0.15 : 0.0 + (v === 0 ? 0.02 : 0.02), dw = 0.1;
      ctx.fillStyle = '#5a3a2a'; ctx.beginPath(); ctx.moveTo(cx + (dxr - dw) * s, b); ctx.lineTo(cx + (dxr - dw) * s, b - 0.14 * s); ctx.arc(cx + dxr * s, b - 0.14 * s, dw * s, Math.PI, 0); ctx.lineTo(cx + (dxr + dw) * s, b); ctx.closePath(); ctx.fill();
      var lx = cx + (hw + 0.07) * s, ly = b - 0.27 * s; // фонарик на столбике рядом с домом, далеко от окон
      ctx.strokeStyle = '#4a3a30'; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.beginPath(); ctx.moveTo(lx, b); ctx.lineTo(lx, ly + 0.05 * s); ctx.stroke();
      if (!outl) { var lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * 0.14); lg.addColorStop(0, 'rgba(255,170,70,0.6)'); lg.addColorStop(1, 'rgba(255,170,70,0)'); ctx.fillStyle = lg; ctx.fillRect(lx - s * 0.14, ly - s * 0.14, s * 0.28, s * 0.28); }
      ctx.fillStyle = '#ff7a3c'; ctx.beginPath(); ctx.ellipse(lx, ly, s * 0.035, s * 0.05, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.ellipse(lx - s * 0.008, ly - s * 0.008, s * 0.012, s * 0.02, 0, 0, TAU); ctx.fill();
    },
    coral: function (ctx, cx, cy, s, c) { // коралловый куст на песчаной кочке (мир 8)
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.02, b, s * 0.4, s * 0.09, 0.3);
      function P(pts, col) { var q = []; for (var i = 0; i < pts.length; i += 2) q.push(cx + pts[i] * s, b + pts[i + 1] * s); poly(ctx, q, col); }
      P([-0.4, 0, -0.34, -0.12, -0.1, -0.18, 0.18, -0.16, 0.38, -0.1, 0.42, 0], '#e9d7a6'); P([0.18, -0.16, 0.38, -0.1, 0.42, 0, 0.1, 0], '#c9b383');
      var br = [[0, -0.14, -0.04, -0.38, -0.28, -0.52, -0.32, -0.72], [0, -0.14, 0.02, -0.46, 0.04, -0.62, 0.1, -0.8], [0.02, -0.14, 0.14, -0.34, 0.3, -0.46, 0.34, -0.64], [-0.03, -0.3, -0.18, -0.36, -0.36, -0.36, -0.4, -0.46]], k, bw = [0.15, 0.13, 0.13, 0.1];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (k = 0; k < br.length; k++) { var q = br[k]; ctx.beginPath(); ctx.moveTo(cx + q[0] * s, b + q[1] * s); ctx.quadraticCurveTo(cx + q[2] * s, b + q[3] * s, cx + q[4] * s, b + q[5] * s); ctx.lineTo(cx + q[6] * s, b + q[7] * s); ctx.strokeStyle = c[0]; ctx.lineWidth = s * bw[k]; ctx.stroke(); }
      for (k = 0; k < br.length; k++) { var q2 = br[k]; ctx.beginPath(); ctx.moveTo(cx + (q2[0] - 0.02) * s, b + q2[1] * s); ctx.quadraticCurveTo(cx + (q2[2] - 0.02) * s, b + q2[3] * s, cx + (q2[4] - 0.02) * s, b + q2[5] * s); ctx.lineTo(cx + (q2[6] - 0.02) * s, b + q2[7] * s); ctx.strokeStyle = c[1]; ctx.lineWidth = s * bw[k] * 0.45; ctx.stroke(); }
      for (k = 0; k < br.length; k++) { ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(cx + br[k][6] * s, b + br[k][7] * s, s * bw[k] * 0.62, 0, TAU); ctx.fill(); ctx.fillStyle = c[2]; ctx.beginPath(); ctx.arc(cx + br[k][6] * s - s * 0.02, b + br[k][7] * s - s * 0.02, s * bw[k] * 0.22, 0, TAU); ctx.fill(); }
    },
    basalt: function (ctx, cx, cy, s, c) { // кластер базальтовых колонн с трещиной лавы (мир 9)
      var b = cy + s * 0.42, k;
      softShadow(ctx, cx + s * 0.02, b, s * 0.4, s * 0.09, 0.3);
      var cols = [[-0.24, 0.17, 0.46], [0.02, 0.19, 0.74], [0.27, 0.15, 0.4]];
      for (k = 0; k < 3; k++) {
        var x = cx + cols[k][0] * s, w = cols[k][1] * s, h = cols[k][2] * s;
        poly(ctx, [x - w, b, x - w, b - h, x, b - h - w * 0.3, x, b], shade(c[1], 0.08));
        poly(ctx, [x, b, x, b - h - w * 0.3, x + w, b - h, x + w, b], shade(c[0], -0.1));
        poly(ctx, [x - w, b - h, x, b - h - w * 0.3, x + w, b - h, x, b - h + w * 0.3], shade(c[1], 0.42));
      }
      ctx.strokeStyle = "#ffd27a"; ctx.lineCap = "round"; ctx.lineWidth = Math.max(2, s * 0.045);
      ctx.beginPath(); ctx.moveTo(cx + 0.02 * s, b - 0.04 * s); ctx.lineTo(cx - 0.04 * s, b - 0.2 * s); ctx.lineTo(cx + 0.06 * s, b - 0.34 * s); ctx.lineTo(cx + 0.0 * s, b - 0.5 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 0.24 * s, b - 0.02 * s); ctx.lineTo(cx - 0.2 * s, b - 0.14 * s); ctx.stroke();
    },
    toro: function (ctx, cx, cy, s, c) { // каменный фонарь садов (мир 10)
      if (OBS_V === 1) { // вариант: маленькая цветущая сакура
        var bb = cy + s * 0.42;
        softShadow(ctx, cx + s * 0.02, bb, s * 0.36, s * 0.09, 0.3);
        poly(ctx, [cx - s * 0.3, bb, cx - s * 0.22, bb - s * 0.08, cx + s * 0.22, bb - s * 0.08, cx + s * 0.3, bb], '#8bc77a');
        ctx.lineCap = 'round'; ctx.strokeStyle = '#6b4535'; ctx.lineWidth = s * 0.08; ctx.beginPath(); ctx.moveTo(cx, bb - s * 0.06); ctx.quadraticCurveTo(cx - s * 0.04, bb - s * 0.25, cx + s * 0.02, bb - s * 0.4); ctx.moveTo(cx - s * 0.02, bb - s * 0.22); ctx.lineTo(cx + s * 0.16, bb - s * 0.4); ctx.moveTo(cx - s * 0.03, bb - s * 0.28); ctx.lineTo(cx - s * 0.18, bb - s * 0.42); ctx.stroke();
        blob(ctx, cx - s * 0.2, bb - s * 0.5, s * 0.2, s * 0.16, '#ff9fc0');
        blob(ctx, cx + s * 0.2, bb - s * 0.5, s * 0.18, s * 0.15, '#ffb3cf');
        blob(ctx, cx, bb - s * 0.62, s * 0.22, s * 0.18, '#ffc6da');
        ctx.fillStyle = '#fff0f5'; for (var pk = 0; pk < 5; pk++) { ctx.beginPath(); ctx.ellipse(cx + (pk - 2) * s * 0.1, bb - s * 0.03 - (pk % 2) * s * 0.02, s * 0.03, s * 0.016, pk, 0, TAU); ctx.fill(); }
        return;
      }
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.02, b, s * 0.36, s * 0.09, 0.3);
      function P(pts, col) { var q = []; for (var i = 0; i < pts.length; i += 2) q.push(cx + pts[i] * s, b + pts[i + 1] * s); poly(ctx, q, col); }
      P([-0.3, 0, -0.3, -0.1, 0.3, -0.1, 0.3, 0], c[0]); P([0.0, 0, 0.0, -0.1, 0.3, -0.1, 0.3, 0], shade(c[0], -0.2));
      P([-0.1, -0.1, -0.1, -0.34, 0.1, -0.34, 0.1, -0.1], c[1]); P([0.02, -0.1, 0.02, -0.34, 0.1, -0.34, 0.1, -0.1], shade(c[1], -0.2));
      P([-0.28, -0.34, -0.28, -0.42, 0.28, -0.42, 0.28, -0.34], shade(c[1], 0.1));
      P([-0.17, -0.42, -0.17, -0.64, 0.17, -0.64, 0.17, -0.42], c[0]); P([0.03, -0.42, 0.03, -0.64, 0.17, -0.64, 0.17, -0.42], shade(c[0], -0.2));
      P([-0.1, -0.5, -0.1, -0.58, 0.04, -0.58, 0.04, -0.5], c[2]);
      P([-0.42, -0.64, -0.2, -0.78, 0.2, -0.78, 0.42, -0.64], shade(c[1], 0.12)); P([0.0, -0.78, 0.2, -0.78, 0.42, -0.64, 0.0, -0.64], shade(c[1], -0.22));
      P([-0.06, -0.78, -0.03, -0.86, 0.03, -0.86, 0.06, -0.78], shade(c[1], 0.2));
    },
    candy: function (ctx, cx, cy, s, c) { // леденец на палочке и мармеладка (мир 11)
      var b = cy + s * 0.42, k;
      softShadow(ctx, cx + s * 0.02, b, s * 0.36, s * 0.09, 0.3);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff6e8'; ctx.lineWidth = s * 0.07; ctx.beginPath(); ctx.moveTo(cx - 0.04 * s, b); ctx.lineTo(cx - 0.04 * s, b - 0.4 * s); ctx.stroke();
      var lx = cx - 0.04 * s, ly = b - 0.56 * s, R = s * 0.3;
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.arc(lx, ly, R, 0, TAU); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(lx, ly, R * 0.94, 0, TAU); ctx.clip();
      ctx.strokeStyle = c[1]; ctx.lineWidth = R * 0.26; ctx.beginPath();
      for (k = 0; k <= 40; k++) { var a = k * 0.32, rr = R * 0.08 + k * R * 0.0245; ctx.lineTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.ellipse(lx - R * 0.3, ly - R * 0.4, R * 0.4, R * 0.2, -0.6, 0, TAU); ctx.fill();
      ctx.restore();
      poly(ctx, [cx + 0.18 * s, b, cx + 0.2 * s, b - 0.12 * s, cx + 0.3 * s, b - 0.18 * s, cx + 0.4 * s, b - 0.12 * s, cx + 0.42 * s, b], c[2]);
      poly(ctx, [cx + 0.3 * s, b - 0.18 * s, cx + 0.4 * s, b - 0.12 * s, cx + 0.42 * s, b, cx + 0.3 * s, b], shade(c[2], -0.2));
    },
    chimney: function (ctx, cx, cy, s, c) { // кусок крыши с печной трубой: тёмная черепица, кирпичная труба
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.02, b, s * 0.4, s * 0.09, 0.3);
      function P(pts, col) { var q = []; for (var i = 0; i < pts.length; i += 2) q.push(cx + pts[i] * s, b + pts[i + 1] * s); poly(ctx, q, col); }
      P([-0.42, 0, -0.42, -0.14, 0.0, -0.56, 0.0, 0], c[0]);
      P([0.0, 0, 0.0, -0.56, 0.42, -0.14, 0.42, 0], shade(c[0], -0.22));
      P([-0.42, -0.14, 0.0, -0.56, 0.0, -0.46, -0.3, -0.12], shade(c[1], 0.1));
      P([0.1, -0.5, 0.1, -0.74, 0.26, -0.74, 0.26, -0.38], c[1]);
      P([0.06, -0.74, 0.3, -0.74, 0.3, -0.8, 0.06, -0.8], shade(c[1], -0.25));
      P([0.1, -0.74, 0.26, -0.74, 0.26, -0.7, 0.1, -0.7], c[2]);
      ctx.strokeStyle = 'rgba(25,15,20,0.45)'; ctx.lineWidth = Math.max(1, s * 0.022); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 0.42 * s, b); ctx.lineTo(cx - 0.42 * s, b - 0.14 * s); ctx.lineTo(cx - 0.0 * s, b - 0.56 * s); ctx.lineTo(cx + 0.42 * s, b - 0.14 * s); ctx.lineTo(cx + 0.42 * s, b); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.rect(cx + 0.1 * s, b - 0.8 * s, 0.2 * s, 0.34 * s); ctx.stroke();
    },
    rock: function (ctx, cx, cy, s, c) { // валун; (cx, cy) - центр клетки, основание ниже центра
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.02, b, s * 0.38, s * 0.09, 0.3);
      function P(pts, col) { var q = []; for (var i = 0; i < pts.length; i += 2) q.push(cx + pts[i] * s, b + pts[i + 1] * s); poly(ctx, q, col); }
      P([-0.4, 0, -0.42, -0.26, -0.24, -0.58, 0.06, -0.72, 0.34, -0.52, 0.42, -0.2, 0.34, 0], c[0]);
      P([-0.4, 0, -0.42, -0.26, -0.24, -0.58, -0.04, -0.3, -0.12, 0], shade(c[1], 0.04));
      P([-0.24, -0.58, 0.06, -0.72, 0.12, -0.42, -0.04, -0.3], shade(c[1], 0.2));
      P([0.12, -0.42, 0.34, -0.52, 0.42, -0.2, 0.34, 0, -0.12, 0, -0.04, -0.3], shade(c[0], -0.22));
      P([0.06, -0.72, 0.34, -0.52, 0.12, -0.42], shade(c[0], 0.06));
      ctx.strokeStyle = 'rgba(30,20,10,0.35)'; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 0.4 * s, b); ctx.lineTo(cx - 0.42 * s, b - 0.26 * s); ctx.lineTo(cx - 0.24 * s, b - 0.58 * s); ctx.lineTo(cx + 0.06 * s, b - 0.72 * s);
      ctx.lineTo(cx + 0.34 * s, b - 0.52 * s); ctx.lineTo(cx + 0.42 * s, b - 0.2 * s); ctx.lineTo(cx + 0.34 * s, b); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(30,20,10,0.28)'; ctx.beginPath(); ctx.moveTo(cx - 0.04 * s, b - 0.3 * s); ctx.lineTo(cx + 0.02 * s, b - 0.12 * s); ctx.stroke();
    },
    iceblock: function (ctx, cx, cy, s, c) { // ледяная глыба: два гранёных кристалла
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.03, b, s * 0.38, s * 0.09, 0.28);
      function prism(x, w, h, tilt) {
        poly(ctx, [x - w, b, x - w, b - h * 0.82, x, b - h, x, b], shade(c[1], 0.1));
        poly(ctx, [x, b, x, b - h, x + w, b - h * 0.82, x + w, b], shade(c[0], -0.1));
        poly(ctx, [x - w, b - h * 0.82, x, b - h, x + w * 0.5, b - h * 0.93, x + w, b - h * 0.82, x + w * 0.2, b - h * 0.74], 'rgba(255,255,255,0.7)');
        ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.2, s * 0.03); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - w * 0.7, b - h * 0.12); ctx.lineTo(x - w * 0.7, b - h * 0.55); ctx.stroke();
      }
      prism(cx + s * 0.22, s * 0.17, s * 0.46, 0);
      prism(cx - s * 0.1, s * 0.25, s * 0.78, 0);
    },
    mushroom: function (ctx, cx, cy, s, c) { // гриб-препятствие: приглушённые цвета, без крупных бликов
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.03, b, s * 0.34, s * 0.085, 0.32);
      column(ctx, cx, b, s * 0.1, s * 0.34, '#d9d0bc');
      // шляпка: огранённый купол
      var cap = [-0.4, -0.3, -0.36, -0.5, -0.18, -0.68, 0.06, -0.74, 0.28, -0.64, 0.4, -0.44, 0.4, -0.3];
      var q = [], i;
      for (i = 0; i < cap.length; i += 2) q.push(cx + cap[i] * s, b + cap[i + 1] * s);
      poly(ctx, q, c[0]);
      poly(ctx, [q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], cx, b - 0.3 * s], shade(c[1], 0.0));
      poly(ctx, [q[6], q[7], q[8], q[9], q[10], q[11], q[12], q[13], cx, b - 0.3 * s], shade(c[0], -0.2));
      poly(ctx, [q[2], q[3], q[4], q[5], q[6], q[7], cx - 0.06 * s, b - 0.52 * s], shade(c[1], 0.1));
      ctx.fillStyle = shade(c[0], -0.38);
      ctx.beginPath(); ctx.ellipse(cx, b - 0.3 * s, s * 0.4, s * 0.07, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = c[2];
      ctx.beginPath(); ctx.arc(cx - s * 0.18, b - s * 0.5, s * 0.045, 0, TAU); ctx.arc(cx + s * 0.12, b - s * 0.44, s * 0.038, 0, TAU); ctx.arc(cx + s * 0.02, b - s * 0.62, s * 0.032, 0, TAU); ctx.fill();
    },
    stormcloud: function (ctx, cx, cy, s, c) { // грозовая туча: тяжёлые тёмные клубы и молния
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.03, b, s * 0.36, s * 0.08, 0.3);
      puffBall(ctx, cx - s * 0.2, b - s * 0.17, s * 0.19, c[0]);
      puffBall(ctx, cx + s * 0.22, b - s * 0.18, s * 0.18, c[0]);
      ctx.fillStyle = shade(c[0], -0.3); rrect(ctx, cx - s * 0.36, b - s * 0.2, s * 0.72, s * 0.2, s * 0.09); ctx.fill();
      puffBall(ctx, cx - s * 0.02, b - s * 0.42, s * 0.25, c[1]);
      puffBall(ctx, cx - s * 0.2, b - s * 0.32, s * 0.15, c[1]);
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#b8860b'; ctx.lineWidth = Math.max(1, s * 0.022); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx + s * 0.08, b - s * 0.3); ctx.lineTo(cx - s * 0.04, b - s * 0.1); ctx.lineTo(cx + s * 0.03, b - s * 0.1);
      ctx.lineTo(cx - s * 0.05, b + s * 0.0); ctx.lineTo(cx + s * 0.14, b - s * 0.14); ctx.lineTo(cx + s * 0.06, b - s * 0.14); ctx.closePath(); ctx.fill(); ctx.stroke();
    },
    moonrock: function (ctx, cx, cy, s, c) { // лунная глыба: угловатый камень, верхние грани светлее, бирюзовый контур 1.5 px
      var b = cy + s * 0.42;
      softShadow(ctx, cx + s * 0.03, b, s * 0.38, s * 0.09, 0.4);
      function P(pts, col) { var q = []; for (var i = 0; i < pts.length; i += 2) q.push(cx + pts[i] * s, b + pts[i + 1] * s); poly(ctx, q, col); }
      P([-0.38, 0, -0.42, -0.3, -0.18, -0.62, 0.1, -0.76, 0.36, -0.46, 0.4, 0, 0.0, 0.04], c[0]);
      P([-0.42, -0.3, -0.18, -0.62, 0.02, -0.34, -0.1, 0.0, -0.38, 0], shade(c[0], 0.22));
      P([-0.18, -0.62, 0.1, -0.76, 0.36, -0.46, 0.14, -0.3, 0.02, -0.34], c[1]);
      P([0.14, -0.3, 0.36, -0.46, 0.4, 0, 0.0, 0.04, -0.1, 0, 0.02, -0.34], shade(c[0], -0.3));
      ctx.strokeStyle = c[2]; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 0.38 * s, b); ctx.lineTo(cx - 0.42 * s, b - 0.3 * s); ctx.lineTo(cx - 0.18 * s, b - 0.62 * s); ctx.lineTo(cx + 0.1 * s, b - 0.76 * s);
      ctx.lineTo(cx + 0.36 * s, b - 0.46 * s); ctx.lineTo(cx + 0.4 * s, b); ctx.lineTo(cx, b + 0.04 * s); ctx.closePath(); ctx.stroke();
    }
  };

  // препятствие: основание в тон земли (~0.2), одна мягкая тень (до 28 %, вниз-вправо), контур ~2 px тёмного тона самого предмета
  function drawObstacle(ctx, x, y, s) {
    var o = TH.obstacle, cx = x + s / 2, cy = y + s / 2, b = cy + s * 0.42, i, off = [[2, 0], [-2, 0], [0, 2], [0, -2], [1.5, 1.5], [-1.5, -1.5]];
    ctx.fillStyle = shade(TH.ground[0], -0.6); ctx.globalAlpha = 0.3;
    ctx.beginPath(); ctx.ellipse(cx, b - s * 0.02, s * 0.44, s * 0.13, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, s * 1.0, s * 1.0); ctx.clip(); // тень не вылезает на соседние клетки
    softShadow(ctx, cx + s * 0.03, b, s * 0.38, s * 0.1, 0.45);
    ctx.restore();
    ctx.save();
    NO_SHADOW = true;
    ctx.shadowColor = shade(TH.ground[0], -0.78); ctx.shadowBlur = 0; // контур: тёмный оттенок мира
    for (i = 0; i < off.length; i++) {
      ctx.shadowOffsetX = off[i][0]; ctx.shadowOffsetY = off[i][1];
      OBSTACLES[o.style](ctx, cx, cy, s, o.c);
    }
    ctx.restore();
    OBSTACLES[o.style](ctx, cx, cy, s, o.c);
    NO_SHADOW = false;
  }

  function drawFlag(ctx, x, y, s, teal) {
    var px = x + s * 0.17, top = y + s * 0.2, bot = y + s * 0.52;
    softShadow(ctx, px, bot, s * 0.08, s * 0.025, 0.25);
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = Math.max(2, s * 0.045); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, bot); ctx.lineTo(px, top); ctx.stroke();
    poly(ctx, [px, top, px + s * 0.2, top + s * 0.07, px, top + s * 0.14], teal ? TEAL : '#e8453c');
    poly(ctx, [px, top, px + s * 0.2, top + s * 0.07, px, top + s * 0.07], teal ? TEAL_L : '#f46a5e');
  }

  // цель: мягкое статичное свечение, звезда с гранями
  function drawGoal(ctx, x, y, s) {
    var cx = x + s / 2, cy = y + s / 2;
    var g = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.5);
    g.addColorStop(0, 'rgba(255,238,140,0.9)'); g.addColorStop(0.5, 'rgba(255,230,120,0.35)'); g.addColorStop(1, 'rgba(255,230,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, TAU); ctx.fill();
    var ro = s * 0.27, ri = s * 0.12, i, pts = [], a;
    for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; pts.push([cx + Math.cos(a) * (i % 2 ? ri : ro), cy + Math.sin(a) * (i % 2 ? ri : ro)]); }
    ctx.fillStyle = 'rgba(40,25,0,0.22)';
    ctx.beginPath(); for (i = 0; i < 10; i++) { if (i === 0) ctx.moveTo(pts[i][0] + s * 0.02, pts[i][1] + s * 0.03); else ctx.lineTo(pts[i][0] + s * 0.02, pts[i][1] + s * 0.03); } ctx.closePath(); ctx.fill();
    for (i = 0; i < 5; i++) { // грани: левая светлее, правая темнее
      var o = pts[i * 2], l = pts[(i * 2 + 9) % 10], r = pts[(i * 2 + 1) % 10];
      poly(ctx, [cx, cy, l[0], l[1], o[0], o[1]], '#ffe27a');
      poly(ctx, [cx, cy, o[0], o[1], r[0], r[1]], '#ffc21f');
    }
    ctx.strokeStyle = '#e0a000'; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineJoin = 'round';
    ctx.beginPath(); for (i = 0; i < 10; i++) { if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]); else ctx.lineTo(pts[i][0], pts[i][1]); } ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(cx - s * 0.07, cy - s * 0.1, s * 0.035, s * 0.02, -0.8, 0, TAU); ctx.fill();
  }
  function hash3(a, b, c) {
    var h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }

  // портал: парное светящееся кольцо с тёмной воронкой; дорога, входящая в портал, видна (рисуется под кольцом)
  function drawPortal(ctx, x, y, s) {
    var cx = x + s / 2, cy = y + s / 2, R = s * 0.34;
    var g = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.45);
    g.addColorStop(0, 'rgba(200,120,255,0.65)'); g.addColorStop(1, 'rgba(200,120,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.45, 0, TAU); ctx.fill();
    var d = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    d.addColorStop(0, '#12062e'); d.addColorStop(0.6, '#3a1380'); d.addColorStop(1, '#7a3fd0');
    ctx.fillStyle = d; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(235,205,255,0.95)'; ctx.lineWidth = Math.max(1.5, s * 0.04);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.66, 0.3, 0.3 + Math.PI * 1.15); ctx.stroke();
    ctx.lineWidth = Math.max(1.2, s * 0.03);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.36, 3.4, 3.4 + Math.PI * 1.1); ctx.stroke();
    ctx.strokeStyle = '#e6bcff'; ctx.lineWidth = Math.max(2.5, s * 0.07);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, s * 0.02);
    ctx.beginPath(); ctx.arc(cx, cy, R + s * 0.035, 0, TAU); ctx.stroke();
  }

  // ---------- ключ, дверь, вторая пара (панда) ----------
  var TY_KEY = 'key', TY_DOOR = 'door', TY_START2 = 'start2', TY_GOAL2 = 'goal2', TEAL = '#2ec4b6', TEAL_L = '#8ff3e6', TEAL_D = '#0d7a71';
  var KEY_TAKEN = false, DOOR_OPEN = false, GOAL2_TAKEN = false;
  function isPadType(ty) { return ty === T.START || ty === T.GOAL || ty === T.PORTAL || ty === TY_KEY || ty === TY_DOOR || ty === TY_START2 || ty === TY_GOAL2; }

  // круглая площадка дороги (как у портала): светлый камень с кольцом
  function drawPad(ctx, cx, cy, R, ring) {
    ctx.fillStyle = 'rgba(25,12,5,0.22)'; ctx.beginPath(); ctx.ellipse(cx + R * 0.1, cy + R * 0.16, R, R * 0.92, 0, 0, TAU); ctx.fill();
    var g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#e9dcc0');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = ring; ctx.lineWidth = Math.max(2, R * 0.12); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  }

  // ключ: крупный золотой, тёмный контур и светлое гало - виден на любом фоне
  function drawKey(ctx, x, y, s) {
    var cx = x + s / 2, cy = y + s / 2, R = s * 0.36;
    drawPad(ctx, cx, cy, R, '#d8a21a');
    var g = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.5);
    g.addColorStop(0, 'rgba(255,240,150,0.7)'); g.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 4);
    var u = s, lw = Math.max(2, s * 0.05);
    function shape() {
      ctx.beginPath(); ctx.arc(-0.2 * u, 0, 0.115 * u, 0, TAU);
      ctx.rect(-0.09 * u, -0.035 * u, 0.4 * u, 0.07 * u);
      ctx.rect(0.2 * u, 0.0, 0.06 * u, 0.13 * u); ctx.rect(0.3 * u, 0.0, 0.05 * u, 0.1 * u);
    }
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = lw * 2.2; shape(); ctx.stroke();
    ctx.fillStyle = '#ffd23f'; shape(); ctx.fill();
    ctx.fillStyle = '#fff1a0'; ctx.beginPath(); ctx.rect(-0.09 * u, -0.035 * u, 0.4 * u, 0.026 * u); ctx.fill();
    ctx.fillStyle = '#a86d00'; ctx.beginPath(); ctx.arc(-0.2 * u, 0, 0.05 * u, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // дверь: каменная арка, деревянная створка, замок; открытая - тёплый свет внутри и створка у края
  function drawDoor(ctx, x, y, s, open) {
    var cx = x + s / 2, cy = y + s / 2, R = s * 0.4, w = s * 0.46, hh = s * 0.58, top = cy - hh / 2, bot = cy + hh / 2, lw = Math.max(1.5, s * 0.035);
    drawPad(ctx, cx, cy, R, '#8a6a3a');
    function arch(ix) {
      var hw = w / 2 - ix;
      ctx.beginPath(); ctx.moveTo(cx - hw, bot - ix * 0.5); ctx.lineTo(cx - hw, top + hw + ix); ctx.arc(cx, top + hw + ix, hw, Math.PI, 0); ctx.lineTo(cx + hw, bot - ix * 0.5); ctx.closePath();
    }
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#9d9487'; ctx.strokeStyle = '#3a3128'; ctx.lineWidth = lw; arch(0); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9c0b0'; ctx.beginPath(); ctx.rect(cx - w / 2, bot - s * 0.05, w, s * 0.05); ctx.fill();
    var ix = s * 0.07;
    if (open) {
      var lg = ctx.createLinearGradient(0, top, 0, bot); lg.addColorStop(0, '#ffe9a0'); lg.addColorStop(1, '#ff9f3c');
      ctx.fillStyle = lg; arch(ix); ctx.fill();
      ctx.fillStyle = '#6b4220'; ctx.strokeStyle = '#3a2210';
      ctx.beginPath(); ctx.moveTo(cx - w / 2 + ix, bot - ix * 0.5); ctx.lineTo(cx - w / 2 + ix + s * 0.1, bot - ix * 0.5 - s * 0.03); ctx.lineTo(cx - w / 2 + ix + s * 0.1, top + s * 0.3); ctx.lineTo(cx - w / 2 + ix, top + s * 0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#8b5a2b'; arch(ix); ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,5,0.55)'; ctx.lineWidth = Math.max(1, s * 0.022);
      ctx.beginPath(); ctx.moveTo(cx - w * 0.17, top + s * 0.1); ctx.lineTo(cx - w * 0.17, bot - ix); ctx.moveTo(cx + w * 0.17, top + s * 0.1); ctx.lineTo(cx + w * 0.17, bot - ix); ctx.stroke();
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = Math.max(1.2, s * 0.03);
      rrect(ctx, cx - s * 0.075, cy - s * 0.02, s * 0.15, s * 0.13, s * 0.025); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.02, s * 0.05, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#5a3a00'; ctx.beginPath(); ctx.arc(cx, cy + s * 0.04, s * 0.02, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#3a3128'; ctx.lineWidth = lw; arch(ix); ctx.stroke();
  }

  // финиш панды: бирюзовое сердечко (другая форма, чем у золотой звезды)
  function drawGoal2(ctx, x, y, s) {
    var cx = x + s / 2, cy = y + s / 2;
    var g = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.5);
    g.addColorStop(0, 'rgba(120,255,235,0.85)'); g.addColorStop(0.5, 'rgba(60,230,210,0.35)'); g.addColorStop(1, 'rgba(60,230,210,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, TAU); ctx.fill();
    var k = s * 0.3;
    function heart(dx, dy) {
      ctx.beginPath(); ctx.moveTo(cx + dx, cy + k * 0.95 + dy);
      ctx.bezierCurveTo(cx - k * 1.35 + dx, cy + k * 0.1 + dy, cx - k * 1.0 + dx, cy - k * 0.95 + dy, cx + dx, cy - k * 0.4 + dy);
      ctx.bezierCurveTo(cx + k * 1.0 + dx, cy - k * 0.95 + dy, cx + k * 1.35 + dx, cy + k * 0.1 + dy, cx + dx, cy + k * 0.95 + dy); ctx.closePath();
    }
    ctx.fillStyle = 'rgba(0,40,40,0.25)'; heart(s * 0.02, s * 0.03); ctx.fill();
    ctx.fillStyle = TEAL; heart(0, 0); ctx.fill();
    ctx.save(); heart(0, 0); ctx.clip();
    ctx.fillStyle = TEAL_L; ctx.beginPath(); ctx.moveTo(cx, cy - k); ctx.lineTo(cx - k * 1.5, cy - k); ctx.lineTo(cx - k * 1.5, cy + k * 0.2); ctx.lineTo(cx, cy - k * 0.1); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = TEAL_D; ctx.lineWidth = Math.max(1.8, s * 0.04); ctx.lineJoin = 'round'; heart(0, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(cx - k * 0.5, cy - k * 0.35, s * 0.05, s * 0.028, -0.7, 0, TAU); ctx.fill();
  }

  // булавка: канцелярская кнопка 33% клетки (шляпка, блик, игла, тень). Стоит целиком в одном углу клетки, где нет дороги
  // (не на линии сгиба), поэтому не закрывает ни дорогу, ни цель. wob - покачивание -1..1
  var PIN_CORNERS = [[0.79, 0.8, B.RIGHT | B.DOWN], [0.21, 0.8, B.LEFT | B.DOWN], [0.79, 0.22, B.RIGHT | B.UP], [0.21, 0.22, B.LEFT | B.UP]];
  function pinCorner(conn) {
    var best = PIN_CORNERS[0], bestN = 9, i;
    for (i = 0; i < 4; i++) {
      var m = conn & PIN_CORNERS[i][2], n = (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0);
      if (n < bestN) { bestN = n; best = PIN_CORNERS[i]; }
    }
    return best;
  }
  function drawPin(ctx, x, y, s, wob, conn, small) { // одинаковая на всех клетках: правый верхний угол, шляпка ~45 % клетки, целиком внутри
    var Rh = Math.max(9, s * 0.225), nl = Rh * 0.8;
    var px = x + s - Rh * 1.3 + wob * s * 0.03, py = y + Rh * 1.3;
    var ux = 0.6, uy = 0.8; // игла вниз-вправо, не уходит на центр клетки
    var sx0 = px + ux * Rh * 0.55, sy0 = py + uy * Rh * 0.55, ex = px + ux * (Rh + nl), ey = py + uy * (Rh + nl);
    var sx0 = px + ux * Rh * 0.55, sy0 = py + uy * Rh * 0.55, ex = px + ux * (Rh + nl), ey = py + uy * (Rh + nl);
    // тень вниз-вправо
    ctx.fillStyle = 'rgba(25,12,5,0.34)';
    ctx.beginPath(); ctx.ellipse(px + Rh * 0.5, py + Rh * 0.62, Rh * 1.0, Rh * 0.72, 0.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(ex + 1.5, ey + 1.5); ctx.lineTo(px + 1.5, py + 3); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(25,12,5,0.3)'; ctx.stroke();
    // игла
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#7d8793'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#f0f4f8'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(sx0 - 0.6, sy0); ctx.lineTo(ex - 0.5, ey - 0.3); ctx.stroke();
    // шляпка: основание-диск и купол
    ctx.fillStyle = '#7d0c1a';
    ctx.beginPath(); ctx.ellipse(px, py + Rh * 0.2, Rh, Rh * 0.86, 0, 0, TAU); ctx.fill();
    var g = ctx.createRadialGradient(px - Rh * 0.38, py - Rh * 0.42, Rh * 0.1, px, py - Rh * 0.08, Rh);
    g.addColorStop(0, '#ff8f89'); g.addColorStop(0.5, '#e32b3a'); g.addColorStop(1, '#a50f22');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py - Rh * 0.08, Rh * 0.94, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90,5,15,0.75)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py - Rh * 0.08, Rh * 0.94, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(px - Rh * 0.36, py - Rh * 0.5, Rh * 0.3, Rh * 0.17, -0.7, 0, TAU); ctx.fill();
  }

  var FLAT_DECOR = { bubbles: 1, ember: 1, petals: 1, sprinkles: 1, tuft: 1, flowers: 1, pebbles: 1, crack: 1, crater: 1, ivy: 1, drift: 1, glowflower: 1 }; // на доске только плоский декор (высокие предметы похожи на преграды)
  function pickDecor(h) {
    var list = TH.decor.filter(function (d) { return !d.nb && FLAT_DECOR[d.k]; }), total = 0, i; // предметы, похожие на препятствия (nb), на доске не рисуются
    for (i = 0; i < list.length; i++) total += list[i].w;
    var v = (h >>> 8) % total;
    for (i = 0; i < list.length; i++) { if (v < list[i].w) return list[i]; v -= list[i].w; }
    return list[0];
  }

  // декор пустых клеток: основание в нижней половине клетки, предмет растёт вверх (деревья 50-65 % клетки)
  var DIM = {}, DIMKEY = "";
  var DECOR_B = null, DECOR_KEY = "", DECOR_SET = {};
  function drawDecor(ctx, x, y, s, cx, cy, board) { // не больше 2 украшений на доску: две пустые клетки с наименьшим хэшем
    var h = hash3(cx, cy, LEVEL_SEED);
    if (board) {
      if (DECOR_B !== board || DECOR_KEY !== LEVEL_SEED + ":" + TH.name) {
        var hs = [], i2, cl2;
        for (i2 = 0; i2 < board.cells.length; i2++) { cl2 = board.cells[i2]; if (cl2.type === T.EMPTY) hs.push([hash3(i2 % board.w, Math.floor(i2 / board.w), LEVEL_SEED), i2 % board.w + "," + Math.floor(i2 / board.w)]); }
        hs.sort(function (p, q) { return p[0] - q[0]; });
        DECOR_SET = {}; for (i2 = 0; i2 < hs.length && i2 < 2; i2++) DECOR_SET[hs[i2][1]] = 1;
        DECOR_B = board; DECOR_KEY = LEVEL_SEED + ":" + TH.name;
      }
      if (!DECOR_SET[cx + "," + cy]) return;
    } else if (h % 100 >= TH.decorChance) return;
    var d = pickDecor(h); if (!d) return;
    // декор мельче (40-45 % клетки), чуть бледнее земли и сдвинут к углу клетки
    var px = x + s * (((h >>> 12) & 1 ? 0.74 : 0.26) + (((h >>> 14) % 100) / 100 - 0.5) * 0.08);
    var by = y + s * (((h >>> 13) & 1 ? 0.88 : 0.56) + (((h >>> 20) % 100) / 100 - 0.5) * 0.06);
    ctx.save();
    ctx.globalAlpha = DIM[cx + "," + cy] ? 0.2 : 0.6; // под стрелками выбранной линии декор приглушён
    ctx.translate(px, by); ctx.scale(0.75, 0.75); ctx.translate(-px, -by);
    ctx.lineCap = 'round';
    DECOR[d.k](ctx, px, by, s, d.c);
    ctx.restore();
  }

  var STUB_DIRS = [[B.UP, 0, -1], [B.RIGHT, 1, 0], [B.DOWN, 0, 1], [B.LEFT, -1, 0]];

  // Для start/goal рисуем отрезок дороги только в сторону соседа, который реально соединён с ним.
  function connectedMask(board, cx, cy) {
    var cell = B.cell(board, cx, cy), mask = 0;
    for (var i = 0; i < STUB_DIRS.length; i++) {
      var d = STUB_DIRS[i];
      if (!(cell.conn & d[0])) continue;
      var nb = B.cell(board, cx + d[1], cy + d[2]);
      if (nb && B.isWalkable(nb) && (nb.conn & B.opposite(d[0]))) mask |= d[0];
    }
    return mask;
  }

  // покачивание булавок: { p: 0..1, c0, c1, r0, r1 } - клетки блокирующей половины (в системе координат доски)
  var WOB = null;
  function pinWobble(cx, cy) {
    if (!WOB || cx < WOB.c0 || cx >= WOB.c1 || cy < WOB.r0 || cy >= WOB.r1) return 0;
    return Math.sin(WOB.p * Math.PI * 6) * (1 - WOB.p);
  }
  function wobbleFor(view) {
    var w = view.pinWobble;
    if (!w || !view.state) return null;
    var b = view.state.board, m = w.move, k = m.at;
    var r = { p: w.p, c0: 0, c1: b.w, r0: 0, r1: b.h };
    if (m.axis === 'V') { if (m.side === 'left') r.c1 = k; else r.c0 = k; }
    else if (m.side === 'top') r.r1 = k; else r.r0 = k;
    return r;
  }

  // две проходки: сначала земля, вода и дороги всех клеток, затем предметы (декор, препятствия, флаг, цель, булавки),
  // чтобы высокие предметы не перекрывались землёй соседних клеток
  var NOPIN = false, GOAL_TAKEN = false;

  function groundTone(ctx, x, y, s, par, cx, cy) {
    ctx.fillStyle = par ? TH.ground[0] : TH.ground[1];
    ctx.fillRect(x, y, s, s);
    var h = hash3(cx, cy, 3);
    // 2-3 треугольных полутона (разница светлоты 3-5 %)
    if (h & 1) poly(ctx, [x, y, x + s, y, x, y + s], 'rgba(255,255,255,0.045)');
    else poly(ctx, [x, y, x + s, y, x + s, y + s], 'rgba(255,255,255,0.045)');
    var q = (h >>> 1) & 3, k = s * 0.5;
    if (q === 0) poly(ctx, [x + s, y + s, x + s - k, y + s, x + s, y + s - k], 'rgba(0,0,0,0.04)');
    else if (q === 1) poly(ctx, [x, y + s, x + k, y + s, x, y + s - k], 'rgba(0,0,0,0.04)');
    else if (q === 2) poly(ctx, [x + s, y, x + s - k, y, x + s, y + k], 'rgba(0,0,0,0.035)');
    if (h & 8) poly(ctx, [x, y, x + k * 0.8, y, x, y + k * 0.8], 'rgba(255,255,255,0.03)');
  }

  // бордюр: дорога идёт мимо площадки героя или его цели и не соединена с ней - низкий заборчик вдоль канта дороги со стороны площадки:
  // светлые столбики с двумя поперечинами и тёмным контуром, небольшая тень; форма канта (прямая и скругление угла), за край дороги не выходит
  function drawCurb(ctx, cell, x, y, s, board, cx, cy) {
    var dirs = [[B.UP, 0, -1], [B.RIGHT, 1, 0], [B.DOWN, 0, 1], [B.LEFT, -1, 0]], k, nb, e = s * 0.235, px = x + s / 2, py = y + s / 2;
    function has(dx, dy) { for (var q = 0; q < 4; q++) if (dirs[q][1] === dx && dirs[q][2] === dy) return !!(cell.conn & dirs[q][0]); return false; }
    function isHeroPad(t) { return t === T.START || t === TY_START2 || t === T.GOAL || t === TY_GOAL2; }
    var ol = shade(TH.road[0], -0.62), lt = '#fff6e0', H = s * 0.15, ex = -H * 0.3, ey = -H;
    for (k = 0; k < 4; k++) {
      var fx = dirs[k][1], fy = dirs[k][2];
      if (cell.conn & dirs[k][0]) continue;
      nb = B.cell(board, cx + fx, cy + fy);
      if (!nb || !isHeroPad(nb.type)) continue;
      var ux = fy !== 0 ? 1 : 0, uy = fy !== 0 ? 0 : 1, cp = has(ux, uy), cn = has(-ux, -uy);
      if (!cp && !cn) continue; // дорога не идёт вдоль этой кромки
      var path = [], posts = [], aF = Math.atan2(fy, fx), bx = px + fx * e, by = py + fy * e;
      if (cn && cp) { path.push([bx - ux * s / 2, by - uy * s / 2], [bx + ux * s / 2, by + uy * s / 2]); }
      else {
        var sx = cp ? 1 : -1, mx = -sx, aM = Math.atan2(mx * uy, mx * ux), d = aM - aF, a, n2, q2;
        while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        path.push([bx + sx * ux * s / 2, by + sx * uy * s / 2], [bx, by]);
        n2 = 6; for (q2 = 1; q2 <= n2; q2++) { a = aF + d * q2 / n2; path.push([px + Math.cos(a) * e, py + Math.sin(a) * e]); }
        if (!has(-fx, -fy)) { var aB = Math.atan2(-fy, -fx), d2 = aB - aM; while (d2 > Math.PI) d2 -= 2 * Math.PI; while (d2 < -Math.PI) d2 += 2 * Math.PI; for (q2 = 1; q2 <= n2; q2++) { a = aM + d2 * q2 / n2; path.push([px + Math.cos(a) * e, py + Math.sin(a) * e]); } }
      }
      // столбики: в начале, в конце и через равные промежутки по длине ломаной
      var lens = [0], m, tot = 0;
      for (m = 1; m < path.length; m++) { tot += Math.sqrt(Math.pow(path[m][0] - path[m - 1][0], 2) + Math.pow(path[m][1] - path[m - 1][1], 2)); lens.push(tot); }
      var np = Math.max(2, Math.round(tot / (s / 3))), target, seg = 1;
      for (m = 0; m <= np; m++) {
        target = tot * m / np; while (seg < path.length - 1 && lens[seg] < target) seg++;
        var tt = (target - lens[seg - 1]) / Math.max(0.0001, lens[seg] - lens[seg - 1]);
        posts.push([path[seg - 1][0] + (path[seg][0] - path[seg - 1][0]) * tt, path[seg - 1][1] + (path[seg][1] - path[seg - 1][1]) * tt]);
      }
      function poly2(w, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (var i = 0; i < path.length; i++) { if (i) ctx.lineTo(path[i][0], path[i][1]); else ctx.moveTo(path[i][0], path[i][1]); } ctx.stroke(); }
      ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
      var rw = Math.max(2.4, s * 0.05), pw = Math.max(4, s * 0.085);
      ctx.translate(s * 0.02, s * 0.035); poly2(rw + 3, 'rgba(0,0,0,0.25)'); ctx.translate(-s * 0.02, -s * 0.035); // тень
      poly2(rw + 3, ol); poly2(rw, lt); // одна толстая перекладина
      for (m = 0; m < posts.length; m++) { ctx.fillStyle = ol; ctx.fillRect(posts[m][0] - pw / 2 - 1.2, posts[m][1] - pw / 2 - 1.2, pw + 2.4, pw + 2.4); }
      for (m = 0; m < posts.length; m++) { ctx.fillStyle = lt; ctx.fillRect(posts[m][0] - pw / 2, posts[m][1] - pw / 2, pw, pw); }
      ctx.restore();
    }
  }
  function drawTileBase(ctx, cell, x, y, s, t, par, board, cx, cy) {
    var ty = cell.type;
    if (REACH && (ty === T.PATH || ty === T.BRIDGE || isPadType(ty))) { var ri = cy * board.w + cx; ROAD_REACH = (REACH.a && REACH.a[ri] ? "a" : "") + (REACH.b && REACH.b[ri] ? "b" : ""); if (ty === T.GOAL) ROAD_REACH = ROAD_REACH.indexOf("a") >= 0 ? "a" : ""; else if (ty === TY_GOAL2) ROAD_REACH = ROAD_REACH.indexOf("b") >= 0 ? "b" : ""; } else ROAD_REACH = "";
    if (ty === T.WATER || ty === T.BRIDGE) {
      drawWater(ctx, x, y, s, t);
      drawShore(ctx, board, cx, cy, x, y, s);
    } else groundTone(ctx, x, y, s, par, cx, cy);
    if (cell.pin) { ctx.fillStyle = 'rgba(40,10,15,0.13)'; ctx.fillRect(x, y, s, s); } // затемняется только земля под дорогой
    if (ty === T.PATH) { drawRoad(ctx, cell.conn, x, y, s, false); drawCurb(ctx, cell, x, y, s, board, cx, cy); }
    else if (isPadType(ty)) drawRoad(ctx, connectedMask(board, cx, cy), x, y, s, true);
    else if (ty === T.BRIDGE) drawBridge(ctx, cell.conn, x, y, s);
    ROAD_REACH = "";
    // фаска: светлый верх-лево, тёмный низ-право + тонкий шов
    var bw = Math.max(1, Math.min(2, s * 0.03));
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x, y, s, bw); ctx.fillRect(x, y, bw, s);
    ctx.fillStyle = 'rgba(0,0,0,0.11)'; ctx.fillRect(x, y + s - bw, s, bw); ctx.fillRect(x + s - bw, y, bw, s);
    ctx.strokeStyle = TH.seam; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  }

  function drawTileObj(ctx, cell, x, y, s, t, board, cx, cy) {
    var ty = cell.type;
    if (cell.pin) { // приколотая клетка слегка затемнена и обведена
      var dk = (function (h) { var q = parseInt(h.slice(1), 16); return 0.3 * (q >> 16) + 0.59 * ((q >> 8) & 255) + 0.11 * (q & 255); })(TH.ground[0]) < 110;
      ctx.strokeStyle = dk ? 'rgba(255,120,130,0.95)' : 'rgba(150,18,34,0.6)'; ctx.lineWidth = dk ? 2.5 : 2; ctx.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
    }
    if (ty === T.START) drawFlag(ctx, x, y, s);
    else if (ty === T.GOAL) { if (!GOAL_TAKEN) drawGoal(ctx, x, y, s); }
    else if (ty === T.PORTAL) drawPortal(ctx, x, y, s);
    else if (ty === TY_KEY) { if (!KEY_TAKEN) drawKey(ctx, x, y, s); else drawPad(ctx, x + s / 2, y + s / 2, s * 0.36, '#d8a21a'); }
    else if (ty === TY_DOOR) drawDoor(ctx, x, y, s, DOOR_OPEN);
    else if (ty === TY_START2) drawFlag(ctx, x, y, s, true);
    else if (ty === TY_GOAL2) { if (!GOAL2_TAKEN) drawGoal2(ctx, x, y, s); }
    else if (ty === T.OBSTACLE) { OBS_V = (((cx || 0) * 7 + (cy || 0) * 13) % 3 + 3) % 3; drawObstacle(ctx, x, y, s); }
    else if (ty === T.EMPTY) drawDecor(ctx, x, y, s, cx, cy, board);
    if (cell.pin && !NOPIN) drawPin(ctx, x, y, s, pinWobble(cx, cy), cell.conn, ty !== T.EMPTY);
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- листы бумаги ----------
  function fullReg(b) { return { c0: 0, c1: b.w, r0: 0, r1: b.h }; }
  var ALL_MG = { l: 1, r: 1, t: 1, b: 1 };
  var BOTTOM = 99999; // нижняя граница свободного места в текущей системе координат (для высоты острова)

  function regionRect(pos, cs, reg, mg) {
    var m = margin(cs);
    var x = pos.x + reg.c0 * cs - (mg.l ? m : 0);
    var y = pos.y + reg.r0 * cs - (mg.t ? m : 0);
    return {
      x: x, y: y,
      w: (reg.c1 - reg.c0) * cs + (mg.l ? m : 0) + (mg.r ? m : 0),
      h: (reg.r1 - reg.r0) * cs + (mg.t ? m : 0) + (mg.b ? m : 0)
    };
  }

  // плавающий низкополигональный остров под листом (в 2-2.5 раза выше торца); ужимается, если тесно по высоте
  function drawIsland(ctx, rc, cs) {
    var th = edgeTh(cs), yTop = rc.y + rc.h + th * 0.5;
    var ih = clamp(BOTTOM - 6 - (rc.y + rc.h + th), 0, cs * 1.35);
    if (ih < 6) return;
    paintPedestal(ctx, rc.x + rc.w * 0.045, rc.w * 0.91, yTop, ih, TH.island, LEVEL_SEED * 7 + WORLD);
    var sg = ctx.createLinearGradient(0, rc.y + rc.h + th, 0, rc.y + rc.h + th + 11);
    sg.addColorStop(0, "rgba(30,18,5,0.32)"); sg.addColorStop(1, "rgba(30,18,5,0)");
    ctx.fillStyle = sg; ctx.fillRect(rc.x + rc.w * 0.045, rc.y + rc.h + th, rc.w * 0.91, 11);
  }

  // кромка земли под торцом листа: полоса 8-12 px цветом земли мира, неровный верх местами заходит на торец
  function drawLip(ctx, rc, cs) {
    var th = edgeTh(cs), x0 = rc.x + rc.w * 0.03, x1 = rc.x + rc.w * 0.97, yb = rc.y + rc.h + th, hh = clamp(Math.round(cs * 0.19), 8, 12);
    if (BOTTOM - yb < hh + 4) return;
    var rn = rng(LEVEL_SEED * 31 + WORLD * 7 + 5), x = x0, up = [], k;
    var acc = (TH.island && TH.island.accent) || TH.ground[0];
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x0, yb + hh * 0.5);
    ctx.lineTo(x0, yb - 1);
    while (x < x1) { var step = 10 + rn() * 14; x = Math.min(x1, x + step); ctx.lineTo(x, yb - 1 - (rn() < 0.4 ? 2 + rn() * 3 : rn() * 1.5)); }
    ctx.lineTo(x1, yb + hh * 0.5);
    for (x = x1; x > x0; x -= 14 + rn() * 10) ctx.lineTo(x, yb + hh * (0.8 + rn() * 0.25));
    ctx.lineTo(x0, yb + hh * 0.7); ctx.closePath();
    var g = ctx.createLinearGradient(0, yb - 3, 0, yb + hh);
    g.addColorStop(0, shade(TH.ground[0], -0.05)); g.addColorStop(0.35, shade(TH.ground[1], -0.22)); g.addColorStop(1, shade(acc, -0.38));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(25,12,5,0.25)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  // лист: торец 14-18 px из трёх слоёв бумаги разной светлоты, мягкая тень вниз-вправо
  function drawSheet(ctx, rc, rounded, cs, shadow, thick) {
    var th = thick ? edgeTh(cs) : 0, rad = rounded ? Math.min(cs * 0.1, 9) : 0, ox = thick ? Math.round(th * 0.28) : 0;
    ctx.save();
    if (thick) {
      var cols = [shade(TH.paperThick, 0.18), TH.paperThick, shade(TH.paperThick, -0.17)];
      if (shadow) { ctx.shadowColor = 'rgba(40,25,5,0.42)'; ctx.shadowBlur = 20; ctx.shadowOffsetX = 5; ctx.shadowOffsetY = 10; }
      ctx.fillStyle = cols[2];
      rrect(ctx, rc.x, rc.y, rc.w + ox, rc.h + th, rad); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.save(); rrect(ctx, rc.x, rc.y, rc.w + ox, rc.h + th, rad); ctx.clip();
      var bh = th / 3, y0 = rc.y + rc.h;
      for (var k = 0; k < 3; k++) { ctx.fillStyle = cols[k]; ctx.fillRect(rc.x, y0 + bh * k - 0.5, rc.w, bh + 1); }
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(rc.x + rc.w, rc.y, ox + 1, rc.h + th); // боковая грань в тени
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(rc.x, y0 + bh - 0.5, rc.w, 1); ctx.fillRect(rc.x, y0 + 2 * bh - 0.5, rc.w, 1);
      ctx.restore();
    }
    ctx.fillStyle = TH.paper;
    rrect(ctx, rc.x, rc.y, rc.w, rc.h, rad); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = TH.paperEdge; ctx.lineWidth = 1.5;
    rrect(ctx, rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2, rad); ctx.stroke();
  }

  function drawTiles(ctx, board, pos, cs, reg, t) {
    var r, c;
    for (r = reg.r0; r < reg.r1; r++) {
      for (c = reg.c0; c < reg.c1; c++) {
        drawTileBase(ctx, B.cell(board, c, r), pos.x + c * cs, pos.y + r * cs, cs, t, (c + r) & 1, board, c, r);
      }
    }
    for (r = reg.r0; r < reg.r1; r++) {
      for (c = reg.c0; c < reg.c1; c++) {
        drawTileObj(ctx, B.cell(board, c, r), pos.x + c * cs, pos.y + r * cs, cs, t, board, c, r);
      }
    }
  }

  function drawRegion(ctx, board, pos, cs, reg, mg, t, island, thick) {
    var rc = regionRect(pos, cs, reg, mg);
    if (island) drawIsland(ctx, rc, cs);
    drawSheet(ctx, rc, mg.l && mg.r && mg.t && mg.b, cs, true, thick === undefined ? !!island : thick);
    if (island) drawLip(ctx, rc, cs);
    drawTiles(ctx, board, pos, cs, reg, t);
    if (island) { // свет сверху-слева
      var rf = regionRect(pos, cs, fullReg(board), ALL_MG); // градиент привязан ко всему листу: у половины на сгибе яркость та же, что у целого поля
      var lg = ctx.createLinearGradient(rf.x, rf.y, rf.x + rf.w, rf.y + rf.h);
      lg.addColorStop(0, 'rgba(255,255,240,0.14)'); lg.addColorStop(0.5, 'rgba(255,255,240,0)'); lg.addColorStop(1, 'rgba(20,10,0,0.12)');
      ctx.fillStyle = lg; ctx.fillRect(pos.x + reg.c0 * cs, pos.y + reg.r0 * cs, (reg.c1 - reg.c0) * cs, (reg.r1 - reg.r0) * cs);
    }
  }

  // ---------- геометрия линий и ходов (используется и для попаданий) ----------
  function lineGeometry(view, line) {
    // линия обрезана строго по краю доски (без выступов за бумагу)
    var b = view.state.board, cs = view.cs, p = view.pos;
    if (line.axis === 'V') {
      var x = p.x + line.at * cs;
      return { x1: x, y1: p.y, x2: x, y2: p.y + b.h * cs };
    }
    var y = p.y + line.at * cs;
    return { x1: p.x, y1: y, x2: p.x + b.w * cs, y2: y };
  }

  function moveRegion(view, mv) {
    var b = view.state.board, cs = view.cs, p = view.pos, k = mv.at;
    if (mv.axis === 'V') {
      if (mv.side === 'left') return { x: p.x, y: p.y, w: k * cs, h: b.h * cs };
      return { x: p.x + k * cs, y: p.y, w: (b.w - k) * cs, h: b.h * cs };
    }
    if (mv.side === 'top') return { x: p.x, y: p.y, w: b.w * cs, h: k * cs };
    return { x: p.x, y: p.y + k * cs, w: b.w * cs, h: (b.h - k) * cs };
  }

  function moveDir(mv) {
    if (mv.side === 'left') return { dx: 1, dy: 0 };
    if (mv.side === 'right') return { dx: -1, dy: 0 };
    if (mv.side === 'top') return { dx: 0, dy: 1 };
    return { dx: 0, dy: -1 };
  }

  function sidesOf(line) {
    return line.axis === 'V' ? ['left', 'right'] : ['top', 'bottom'];
  }

  // кнопки-стрелки: непрозрачные круги 44-48 px по обе стороны линии. Место вдоль линии выбирается перебором со штрафом:
  // круги не должны закрывать героя, цель, портал, дорогу, препятствие и пересечение с другой линией; при равенстве - ближе к середине.
  var ARROW_TS = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];
  var ANCH = { key: '', t: 0.5 };
  function arrowR(cs) { return clamp(Math.round(cs * 0.8 / 2), 22, 24); }
  function arrowCenters(view, line, t) {
    var cs = view.cs, p = view.pos, b = view.state.board, r = arrowR(cs), off = r + 9, a, c;
    if (line.axis === 'V') { var X = p.x + line.at * cs, Y = p.y + b.h * cs * t; a = [X - off, Y]; c = [X + off, Y]; }
    else { var Y2 = p.y + line.at * cs, X2 = p.x + b.w * cs * t; a = [X2, Y2 - off]; c = [X2, Y2 + off]; }
    return [a, c];
  }
  function circleHitsRect(cx, cy, r, x, y, w, h) {
    var nx = clamp(cx, x, x + w), ny = clamp(cy, y, y + h), dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }
  function arrowPenalty(view, line, t) {
    var cs = view.cs, p = view.pos, b = view.state.board, r = arrowR(cs), cs2 = arrowCenters(view, line, t), pen = Math.abs(t - 0.5) * 2, i, x, y, k;
    for (k = 0; k < 2; k++) {
      var cx = cs2[k][0], cy = cs2[k][1];
      for (y = 0; y < b.h; y++) for (x = 0; x < b.w; x++) {
        if (!circleHitsRect(cx, cy, r, p.x + x * cs, p.y + y * cs, cs, cs)) continue;
        var cell = B.cell(b, x, y), ty = cell.type;
        if (isPadType(ty)) pen += 100;
        else if (ty === T.OBSTACLE) pen += 30;
        else if (ty === T.PATH || ty === T.BRIDGE) pen += cell.conn ? 25 : 0;
        if (cell.pin) pen += 10;
      }
      for (i = 0; i < view.state.lines.length; i++) {
        var o = view.state.lines[i];
        if (o.axis === line.axis && o.at === line.at) continue;
        if (o.axis === 'V') { if (Math.abs(cx - (p.x + o.at * cs)) < r + 2) pen += o.axis === line.axis ? 15 : 40; }
        else if (Math.abs(cy - (p.y + o.at * cs)) < r + 2) pen += o.axis === line.axis ? 15 : 40;
      }
    }
    return pen;
  }
  // точка вдоль линии (0..1), где стоят обе стрелки
  function arrowT(view, line) {
    var key = [B.serialize(view.state.board), view.cs, view.pos.x, view.pos.y, line.axis, line.at, view.cssW, view.cssH].join('|');
    if (ANCH.key === key) return ANCH.t;
    var best = 0.5, bestP = 1e9;
    for (var i = 0; i < ARROW_TS.length; i++) {
      var pn = arrowPenalty(view, line, ARROW_TS[i]);
      if (pn < bestP - 1e-9) { bestP = pn; best = ARROW_TS[i]; }
    }
    ANCH.key = key; ANCH.t = best;
    return best;
  }
  // точка на линии между кругами (сюда же указывают рука обучения и подсказка)
  function arrowAnchor(view, line) {
    var c = arrowCenters(view, line, arrowT(view, line));
    return { x: (c[0][0] + c[1][0]) / 2, y: (c[0][1] + c[1][1]) / 2 };
  }
  function arrowFor(view, mv) {
    var rg = moveRegion(view, mv), d = moveDir(mv), r = arrowR(view.cs);
    var c = arrowCenters(view, mv, arrowT(view, mv)), pick = (mv.side === 'left' || mv.side === 'top') ? c[0] : c[1];
    var cx = clamp(pick[0], r + 4, Math.max(r + 4, view.cssW - r - 4)), cy = clamp(pick[1], r + 4, Math.max(r + 4, view.cssH - r - 4));
    return { move: mv, region: rg, dx: d.dx, dy: d.dy, cx: cx, cy: cy, r: r, hr: r + 7 };
  }

  // только допустимые стороны
  function arrowsFor(view, line) {
    var res = [], sides = sidesOf(line);
    for (var i = 0; i < sides.length; i++) {
      var mv = { axis: line.axis, at: line.at, side: sides[i] };
      if (FW.Folding.canFold(view.state, mv)) res.push(arrowFor(view, mv));
    }
    return res;
  }

  function hitLine(view, px, py) {
    var lines = view.state.lines, th = Math.max(14, view.cs * 0.28), best = null, bestD = 1e9;
    for (var i = 0; i < lines.length; i++) {
      var g = lineGeometry(view, lines[i]), d;
      if (lines[i].axis === 'V') {
        if (py < g.y1 - th || py > g.y2 + th) continue;
        d = Math.abs(px - g.x1);
      } else {
        if (px < g.x1 - th || px > g.x2 + th) continue;
        d = Math.abs(py - g.y1);
      }
      if (d <= th && d < bestD) { best = lines[i]; bestD = d; }
    }
    return best;
  }

  function sameLine(a, b) { return !!a && !!b && a.axis === b.axis && a.at === b.at; }

  // ---------- стрелки и линии ----------
  function drawArrow(ctx, a, color, t, strong, alpha) {
    var nudge = t ? Math.sin(t * 6) * a.r * 0.1 : 0, r = a.r;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    ctx.translate(a.cx + a.dx * nudge, a.cy + a.dy * nudge);
    ctx.shadowColor = 'rgba(50,25,0,0.42)'; ctx.shadowBlur = 8; ctx.shadowOffsetX = 2; ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#d98200';
    ctx.beginPath(); ctx.arc(0, 2.5, r, 0, TAU); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#FFAE22';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.ellipse(-r * 0.22, -r * 0.5, r * 0.55, r * 0.28, -0.4, 0, TAU); ctx.fill();
    ctx.rotate(Math.atan2(a.dy, a.dx));
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(160,80,0,0.35)'; ctx.lineWidth = 1; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.5, 0); ctx.lineTo(-r * 0.06, -r * 0.46); ctx.lineTo(-r * 0.06, -r * 0.18);
    ctx.lineTo(-r * 0.5, -r * 0.18); ctx.lineTo(-r * 0.5, r * 0.18); ctx.lineTo(-r * 0.06, r * 0.18);
    ctx.lineTo(-r * 0.06, r * 0.46);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // линия сгиба: невыбранная - тонкий пунктир (штрих 10, пробел 7, 2.3 px, 62 %), на рамке у концов скруглённые язычки 10x16.
  // Выбранная (highlight) - сплошная и светящаяся. dim - линию нельзя сложить ни в одну сторону
  var LINE_A = 1; // общий множитель непрозрачности (на время предпросмотра 0.3)
  function drawLine(ctx, view, line, highlight, alpha, animT, dim) {
    var g = lineGeometry(view, line), vert = line.axis === 'V', cs = view.cs;
    var hx = vert ? -1.5 : 0, hy = vert ? 0 : -1.5, F = TH.foldLine, p = view.pos;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalAlpha = (highlight && alpha !== undefined ? alpha : 1) * (dim ? 0.38 : 1) * LINE_A;
    if (highlight) {
      ctx.globalAlpha *= 0.6;
      ctx.strokeStyle = F.glow; ctx.lineWidth = 18;
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.globalAlpha /= 0.6;
      ctx.strokeStyle = F.glow; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.strokeStyle = F.cut; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.strokeStyle = F.edge; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(g.x1 + hx, g.y1 + hy); ctx.lineTo(g.x2 + hx, g.y2 + hy); ctx.stroke();
    } else {
      ctx.globalAlpha *= 0.62;
      ctx.setLineDash([10, 7]);
      ctx.strokeStyle = F.cut; ctx.lineWidth = 2.3;
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha /= 0.62;
    }
    // язычки на рамке: бумажные скруглённые 10x16, выступают за край листа
    var ends = [[g.x1, g.y1, -1], [g.x2, g.y2, 1]];
    for (var i = 0; i < 2; i++) {
      var ex = ends[i][0], ey = ends[i][1], sg = ends[i][2], len = 16, tx, ty, tw, th;
      if (vert) {
        len = Math.min(16, sg < 0 ? ey - 2 : view.cssH - ey - 2); if (len < 6) continue;
        tw = 10; th = len + 2; tx = ex - 5; ty = sg < 0 ? ey - len : ey - 2;
      } else {
        len = Math.min(16, sg < 0 ? ex - 2 : view.cssW - ex - 2); if (len < 6) continue;
        tw = len + 2; th = 10; tx = sg < 0 ? ex - len : ex - 2; ty = ey - 5;
      }
      ctx.fillStyle = TH.paper; rrect(ctx, tx, ty, tw, th, 4.5); ctx.fill();
      ctx.strokeStyle = shade(TH.paperThick, -0.1); ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = F.cut; ctx.globalAlpha *= 0.7; ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (vert) { ctx.moveTo(ex, ty + 3.5); ctx.lineTo(ex, ty + th - 3.5); } else { ctx.moveTo(tx + 3.5, ey); ctx.lineTo(tx + tw - 3.5, ey); }
      ctx.stroke(); ctx.globalAlpha /= 0.7;
    }
    ctx.restore();
  }

  // ---------- герой ----------
  // r - радиус тела; (cx, cy) - центр тела. mood: 'idle' | 'happy' (руки вверх, радость)
  function foxBody(ctx, cx, cy, r, mood, noShadow, noTuft, noEars) {
    var happy = mood === 'happy', OR = '#ff9a3c', DK = '#b4561b', LT = '#ffc27a', CR = '#ffebd0', sd, g, i, sm = r < 11;
    var lw = Math.max(1.3, r * 0.08);
    if (!noShadow) {
      ctx.fillStyle = 'rgba(25,15,5,0.24)';
      ctx.beginPath(); ctx.ellipse(cx + r * 0.2, cy + r * 1.12, r * 0.95, r * 0.27, 0, 0, TAU); ctx.fill();
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // хвост: узкий у тела, шире к последней трети, кончик скруглён и загнут к телу; белая треть с мягкими зубцами
    ctx.save();
    var ty = happy ? -r * 0.12 : 0;
    var tailP = function () {
      ctx.beginPath(); ctx.moveTo(cx + r * 0.62, cy + r * 0.9);
      ctx.bezierCurveTo(cx + r * 1.0, cy + r * 1.06 + ty, cx + r * 1.56, cy + r * 0.92 + ty, cx + r * 1.66, cy + r * 0.38 + ty);
      ctx.bezierCurveTo(cx + r * 1.74, cy - r * 0.04 + ty, cx + r * 1.52, cy - r * 0.34 + ty, cx + r * 1.3, cy - r * 0.3 + ty);
      ctx.bezierCurveTo(cx + r * 1.34, cy - r * 0.08 + ty, cx + r * 1.2, cy + r * 0.12 + ty, cx + r * 0.98, cy + r * 0.32);
      ctx.closePath();
    };
    g = ctx.createLinearGradient(cx + r * 0.7, cy + r * 0.9, cx + r * 1.6, cy - r * 0.3);
    g.addColorStop(0, '#e07a22'); g.addColorStop(1, LT);
    tailP(); ctx.fillStyle = g; ctx.fill();
    ctx.save(); tailP(); ctx.clip();
    ctx.fillStyle = '#fffaf0'; ctx.beginPath();
    for (i = 0; i <= 40; i++) { var ta = i / 40 * TAU, tr = r * (0.62 + 0.07 * Math.sin(ta * 3 + 0.4)); ctx.lineTo(cx + r * 1.5 + Math.cos(ta) * tr, cy - r * 0.3 + ty + Math.sin(ta) * tr); }
    ctx.closePath(); ctx.fill();
    ctx.restore();
    tailP(); ctx.strokeStyle = DK; ctx.lineWidth = lw; ctx.stroke();
    ctx.restore();
    // ножки: светлый верх, тёмный низ, две чёрточки пальцев
    for (sd = -1; sd <= 1; sd += 2) {
      g = ctx.createLinearGradient(0, cy + r * 0.8, 0, cy + r * 1.2); g.addColorStop(0, '#e0802a'); g.addColorStop(1, '#6e300c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx + sd * r * 0.42, cy + r * 0.98, r * 0.3, r * 0.21, 0, 0, TAU); ctx.fill();
      if (!sm) { ctx.strokeStyle = 'rgba(40,15,5,0.7)'; ctx.lineWidth = Math.max(1, r * 0.05); ctx.beginPath(); ctx.moveTo(cx + sd * r * 0.36, cy + r * 1.06); ctx.lineTo(cx + sd * r * 0.36, cy + r * 1.16); ctx.moveTo(cx + sd * r * 0.5, cy + r * 1.06); ctx.lineTo(cx + sd * r * 0.5, cy + r * 1.16); ctx.stroke(); }
    }
    if (happy) { // руки: короче, толще у плеча, сужаются; лапа с подушечками
      for (sd = -1; sd <= 1; sd += 2) {
        var sx = cx + sd * r * 0.6, sy = cy + r * 0.18, hx = cx + sd * r * 1.24, hy = cy - r * 0.82, dx = hx - sx, dy = hy - sy, dl = Math.sqrt(dx * dx + dy * dy), nx = -dy / dl, ny = dx / dl;
        ctx.beginPath(); ctx.moveTo(sx + nx * r * 0.27, sy + ny * r * 0.27); ctx.lineTo(hx + nx * r * 0.14, hy + ny * r * 0.14); ctx.lineTo(hx - nx * r * 0.14, hy - ny * r * 0.14); ctx.lineTo(sx - nx * r * 0.27, sy - ny * r * 0.27); ctx.closePath();
        g = ctx.createLinearGradient(sx - nx * r * 0.25, sy - ny * r * 0.25, sx + nx * r * 0.25, sy + ny * r * 0.25); g.addColorStop(0, '#ffa850'); g.addColorStop(1, '#e07a22');
        ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = DK; ctx.lineWidth = lw; ctx.stroke();
        ctx.fillStyle = '#7a3a10'; ctx.beginPath(); ctx.arc(hx, hy, r * 0.24, 0, TAU); ctx.fill(); // тёмная «варежка»
        ctx.fillStyle = LT; ctx.strokeStyle = DK; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(hx, hy + r * 0.04, r * 0.2, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b4561b'; ctx.beginPath(); ctx.ellipse(hx, hy + r * 0.08, r * 0.09, r * 0.07, 0, 0, TAU); ctx.fill(); // подушечка
        if (!sm) { for (i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(hx + i * r * 0.095, hy - r * 0.05, r * 0.033, 0, TAU); ctx.fill(); } }
      }
    }
    for (sd = -1; sd <= 1 && !noEars; sd += 2) { // уши: шире в основании, разведены, скруглённый кончик, мягкая середина
      var earP = function () {
        ctx.beginPath(); ctx.moveTo(cx + sd * r * 0.94, cy - r * 0.28); ctx.lineTo(cx + sd * r * 0.86, cy - r * 1.2);
        ctx.quadraticCurveTo(cx + sd * r * 0.82, cy - r * 1.42, cx + sd * r * 0.64, cy - r * 1.2); ctx.lineTo(cx + sd * r * 0.0, cy - r * 0.86); ctx.closePath();
      };
      earP(); g = ctx.createLinearGradient(cx + sd * r * 0.1, cy - r * 0.9, cx + sd * r * 0.8, cy - r * 1.3); g.addColorStop(0, OR); g.addColorStop(1, '#ee8a2c'); ctx.fillStyle = g; ctx.fill();
      ctx.save(); earP(); ctx.clip(); ctx.fillStyle = '#5e2c0e'; // тёмный кончик: треугольник по форме уха с вогнутым краем
      ctx.beginPath(); ctx.moveTo(cx + sd * r * 1.05, cy - r * 1.0); ctx.quadraticCurveTo(cx + sd * r * 0.78, cy - r * 1.14, cx + sd * r * 0.4, cy - r * 1.2); ctx.lineTo(cx + sd * r * 0.4, cy - r * 1.5); ctx.lineTo(cx + sd * r * 1.05, cy - r * 1.5); ctx.closePath(); ctx.fill();
      ctx.restore();
      earP(); ctx.strokeStyle = DK; ctx.lineWidth = lw; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + sd * r * 0.78, cy - r * 0.6); ctx.lineTo(cx + sd * r * 0.74, cy - r * 1.02); ctx.quadraticCurveTo(cx + sd * r * 0.72, cy - r * 1.1, cx + sd * r * 0.64, cy - r * 1.0); ctx.lineTo(cx + sd * r * 0.3, cy - r * 0.8); ctx.closePath();
      g = ctx.createLinearGradient(cx + sd * r * 0.4, cy - r * 0.6, cx + sd * r * 0.7, cy - r * 1.1); g.addColorStop(0, '#ffc9b4'); g.addColorStop(1, '#ff9e86'); ctx.fillStyle = g; ctx.fill();
    }
    // голова
    g = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.5, r * 0.1, cx, cy, r * 1.08);
    g.addColorStop(0, '#ffc27a'); g.addColorStop(0.45, OR); g.addColorStop(1, '#e07a22');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    g = ctx.createLinearGradient(0, cy - r, 0, cy + r); g.addColorStop(0, DK); g.addColorStop(1, '#8f4210'); // контур тоньше, снизу темнее
    ctx.strokeStyle = g; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
    if (!sm) { // блик сверху слева
      g = ctx.createRadialGradient(cx - r * 0.36, cy - r * 0.66, 0, cx - r * 0.36, cy - r * 0.66, r * 0.32); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx - r * 0.36, cy - r * 0.66, r * 0.34, r * 0.2, -0.5, 0, TAU); ctx.fill();
    }
    if (!noTuft) { // небольшой хохолок
      ctx.beginPath(); ctx.moveTo(cx - r * 0.16, cy - r * 0.96); ctx.quadraticCurveTo(cx - r * 0.12, cy - r * 1.22, cx + r * 0.06, cy - r * 1.3); ctx.quadraticCurveTo(cx + r * 0.04, cy - r * 1.14, cx + r * 0.18, cy - r * 0.98); ctx.quadraticCurveTo(cx, cy - r * 0.9, cx - r * 0.16, cy - r * 0.96); ctx.closePath();
      ctx.fillStyle = OR; ctx.fill(); ctx.strokeStyle = DK; ctx.lineWidth = lw * 0.8; ctx.stroke();
    }
    // одна цельная маска (широкое перевёрнутое сердце): две дуги под глазами, мысик над носом, сужается к подбородку, ободок до контура рыжий
    var maskP = function () {
      ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.02);
      ctx.bezierCurveTo(cx + r * 0.08, cy + r * 0.08, cx + r * 0.14, cy + r * 0.12, cx + r * 0.3, cy + r * 0.1);
      ctx.bezierCurveTo(cx + r * 0.46, cy + r * 0.08, cx + r * 0.62, cy + r * 0.08, cx + r * 0.72, cy + r * 0.14);
      ctx.bezierCurveTo(cx + r * 0.82, cy + r * 0.2, cx + r * 0.82, cy + r * 0.34, cx + r * 0.78, cy + r * 0.42);
      ctx.bezierCurveTo(cx + r * 0.7, cy + r * 0.62, cx + r * 0.5, cy + r * 0.76, cx + r * 0.3, cy + r * 0.82);
      ctx.bezierCurveTo(cx + r * 0.16, cy + r * 0.86, cx + r * 0.06, cy + r * 0.86, cx, cy + r * 0.86);
      ctx.bezierCurveTo(cx - r * 0.06, cy + r * 0.86, cx - r * 0.16, cy + r * 0.86, cx - r * 0.3, cy + r * 0.82);
      ctx.bezierCurveTo(cx - r * 0.5, cy + r * 0.76, cx - r * 0.7, cy + r * 0.62, cx - r * 0.78, cy + r * 0.42);
      ctx.bezierCurveTo(cx - r * 0.82, cy + r * 0.34, cx - r * 0.82, cy + r * 0.2, cx - r * 0.72, cy + r * 0.14);
      ctx.bezierCurveTo(cx - r * 0.62, cy + r * 0.08, cx - r * 0.46, cy + r * 0.08, cx - r * 0.3, cy + r * 0.1);
      ctx.bezierCurveTo(cx - r * 0.14, cy + r * 0.12, cx - r * 0.08, cy + r * 0.08, cx, cy - r * 0.02); ctx.closePath();
    };
    maskP(); ctx.fillStyle = CR; ctx.fill();
    if (!sm) { // размытый персиковый румянец внутри маски
      ctx.save(); maskP(); ctx.clip();
      for (sd = -1; sd <= 1; sd += 2) { g = ctx.createRadialGradient(cx + sd * r * 0.54, cy + r * 0.34, 0, cx + sd * r * 0.54, cy + r * 0.34, r * 0.22); g.addColorStop(0, 'rgba(255,140,110,0.34)'); g.addColorStop(1, 'rgba(255,140,110,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + sd * r * 0.54, cy + r * 0.34, r * 0.22, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    ctx.strokeStyle = '#2b1b0e'; ctx.fillStyle = '#2b1b0e';
    if (happy) { // радостные глаза-дуги и открытый рот
      ctx.lineWidth = Math.max(1.4, r * 0.12);
      ctx.beginPath(); ctx.arc(cx - r * 0.38, cy - r * 0.06, r * 0.18, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + r * 0.38, cy - r * 0.06, r * 0.18, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#7a1f12'; ctx.beginPath(); ctx.arc(cx, cy + r * 0.2, r * 0.27, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff7f7f'; ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.4, r * 0.14, r * 0.07, 0, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(cx - r * 0.38, cy - r * 0.14, r * 0.17, r * 0.23, 0, 0, TAU); ctx.ellipse(cx + r * 0.38, cy - r * 0.14, r * 0.17, r * 0.23, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(cx - r * 0.44, cy - r * 0.22, r * 0.065, 0, TAU); ctx.arc(cx + r * 0.32, cy - r * 0.22, r * 0.065, 0, TAU); ctx.fill();
      if (!sm) { ctx.beginPath(); ctx.arc(cx - r * 0.33, cy - r * 0.07, r * 0.033, 0, TAU); ctx.arc(cx + r * 0.43, cy - r * 0.07, r * 0.033, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe2b0'; ctx.beginPath(); ctx.arc(cx - r * 0.38, cy - r * 0.46, r * 0.035, 0, TAU); ctx.arc(cx + r * 0.38, cy - r * 0.46, r * 0.035, 0, TAU); ctx.fill(); } // светлые точки-брови
      ctx.strokeStyle = '#2b1b0e'; ctx.lineWidth = Math.max(1.2, r * 0.085);
      ctx.beginPath(); ctx.arc(cx, cy + r * 0.2, r * 0.2, 0.22 * Math.PI, 0.78 * Math.PI); ctx.stroke();
    }
    ctx.fillStyle = '#4a2410'; ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.12, r * 0.12, r * 0.085, 0, 0, TAU); ctx.fill();
    if (!sm) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(cx - r * 0.035, cy + r * 0.095, r * 0.04, r * 0.024, 0, 0, TAU); ctx.fill(); }
  }

  // лапки лисы в спокойной позе (поверх наряда): капли с тёмными «варежками»
  function foxPaws(ctx, cx, cy, r) {
    var sd, g;
    ctx.save(); ctx.lineWidth = Math.max(1.2, r * 0.075); ctx.strokeStyle = '#b4561b';
    for (sd = -1; sd <= 1; sd += 2) {
      var px = cx + sd * r * 0.74, py = cy + r * 0.8;
      g = ctx.createLinearGradient(px, py - r * 0.2, px, py + r * 0.2); g.addColorStop(0, "#ffb066"); g.addColorStop(1, "#ff9a3c");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, r * 0.17, r * 0.21, sd * 0.35, 0, TAU); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = "#7a3a10"; ctx.beginPath(); ctx.arc(px - sd * r * 0.04, py + r * 0.4, r * 0.28, 0, TAU); ctx.fill(); ctx.restore(); // тёмная варежка с дугой
      ctx.beginPath(); ctx.ellipse(px, py, r * 0.17, r * 0.21, sd * 0.35, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }

  function foldedStar(ctx, x, y, R, fill, stroke, lw) {
    var i, a, rr;
    ctx.beginPath();
    for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; rr = i % 2 ? R * 0.45 : R; if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
  }

  // наряды: рисуются поверх головы; (cx, cy) - центр тела, r - радиус. Глаза (±0.38r, -0.14r) не закрываются (кроме очков)
  // слои: тень на герое -> предмет (тёмный контур своего оттенка, градиент света сверху-слева, блик, тень снизу)
  var OUTFITS = ['scarf', 'cap', 'bow', 'glasses', 'beanie', 'crown', 'wizard', 'star', 'flowers', 'headphones', 'pirate', 'cape', 'santa', 'astronaut'];
  function quadPt(ax, ay, cxp, cyp, bx, by, u) {
    var v = 1 - u; return [v * v * ax + 2 * u * v * cxp + u * u * bx, v * v * ay + 2 * u * v * cyp + u * u * by];
  }
  function drawOutfit(ctx, cx, cy, r, id, layer) {
    var sm = r < 11; // мелкий размер: силуэт, 2 цвета, одна крупная деталь
    var lw = Math.max(1.3, r * 0.085), i, u, p, q, g;
    function X(v) { return cx + v * r; }
    function Y(v) { return cy + v * r; }
    function earCovers(fill, stroke) { // уши спрятаны под нарядом: выступы цвета наряда
      for (var e = -1; e <= 1; e += 2) { ctx.beginPath(); ctx.moveTo(X(e * 0.92), Y(-0.3)); ctx.lineTo(X(e * 0.78), Y(-1.34)); ctx.lineTo(X(e * 0.04), Y(-0.92)); ctx.closePath(); fillStroke(fill, stroke); }
    }
    function headShadow(pathFn) { // мягкая тёмно-оранжевая тень предмета на герое
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.99, 0, TAU); ctx.clip();
      ctx.translate(r * 0.03, r * 0.11); ctx.fillStyle = 'rgba(150,64,10,0.34)'; pathFn(); ctx.fill(); ctx.restore();
    }
    function fillStroke(fill, stroke, w) { ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = w || lw; ctx.stroke(); }
    function vgrad(y0, y1, c0, c1, x0, x1) { var gg = ctx.createLinearGradient(x0 === undefined ? cx - r : x0, y0, x1 === undefined ? cx + r : x1, y1); gg.addColorStop(0, c0); gg.addColorStop(1, c1); return gg; }
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = lw;
    if (layer !== "back" && (id === "cap" || id === "beanie" || id === "santa" || id === "pirate")) ctx.translate(0, -r * 0.09); // головной убор чуть выше: над глазами виден оранжевый просвет
    if (layer === 'back') { // позади тела
      if (id === 'cape') { // колокол с обеих сторон, 4 волны снизу, складки лучами от плеч; лацканы-воротник позади головы
        var CV0 = '#e0393e', CVL0 = '#f0686b', CVD0 = '#7d1420', CVF = '#b3262e';
        var capeP = function () {
          ctx.beginPath(); ctx.moveTo(X(-0.85), Y(-0.05)); ctx.bezierCurveTo(X(-1.2), Y(0.05), X(-1.5), Y(0.5), X(-1.55), Y(0.95));
          ctx.quadraticCurveTo(X(-1.18), Y(1.08), X(-0.8), Y(0.95)); ctx.quadraticCurveTo(X(-0.42), Y(0.84), X(-0.05), Y(0.95)); ctx.quadraticCurveTo(X(0.33), Y(1.08), X(0.7), Y(0.95)); ctx.quadraticCurveTo(X(1.08), Y(0.84), X(1.45), Y(0.95));
          ctx.bezierCurveTo(X(1.4), Y(0.5), X(1.2), Y(0.05), X(0.85), Y(-0.05)); ctx.quadraticCurveTo(X(0), Y(0.12), X(-0.85), Y(-0.05)); ctx.closePath();
        };
        capeP(); fillStroke(vgrad(Y(-0.1), Y(1.1), CVL0, CV0, X(-1.3), X(1.3)), CVD0);
        if (!sm) { ctx.save(); capeP(); ctx.clip(); ctx.strokeStyle = CVF; ctx.lineWidth = lw * 1.1; ctx.beginPath();
          ctx.moveTo(X(-0.7), Y(0.1)); ctx.quadraticCurveTo(X(-1.0), Y(0.5), X(-1.0), Y(0.95)); ctx.moveTo(X(-0.55), Y(0.2)); ctx.quadraticCurveTo(X(-0.6), Y(0.6), X(-0.55), Y(0.9)); ctx.moveTo(X(0.7), Y(0.1)); ctx.quadraticCurveTo(X(1.0), Y(0.5), X(1.02), Y(0.95)); ctx.moveTo(X(0.55), Y(0.2)); ctx.quadraticCurveTo(X(0.6), Y(0.6), X(0.58), Y(0.9)); ctx.stroke(); ctx.restore(); }
        for (i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(X(i * 0.95), Y(0.1)); ctx.lineTo(X(i * 1.2), Y(-0.4)); ctx.lineTo(X(i * 0.8), Y(-0.2)); ctx.closePath(); fillStroke(vgrad(Y(-0.4), Y(0.1), CVL0, CV0, X(-1), X(1)), CVD0); }
      } else if (id === 'astronaut') { // контур стекла позади (лапы и хвост рисуются поверх него снаружи)
        ctx.save(); ctx.beginPath(); ctx.rect(cx - r * 2, cy - r * 2.2, r * 4, r * 2.82); ctx.clip(); ctx.beginPath(); ctx.arc(cx, cy - r * 0.22, r * 1.38, 0, TAU); ctx.strokeStyle = '#8fb0d8'; ctx.lineWidth = Math.max(1.6, r * 0.07); ctx.stroke(); ctx.restore(); // обрезано по ободу
      }
    } else if (id === 'scarf') {
      var SC = '#d9393f', SL = '#f06a69', SD = '#9c2b38', SS = '#a8222c';
      var A = [X(-1.06), Y(0.5)], C = [X(0), Y(0.66)], B = [X(1.06), Y(0.5)], A2 = [X(-1.1), Y(0.66)], C2 = [X(0), Y(1.12)], B2 = [X(1.1), Y(0.66)];
      var band = function () { ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.quadraticCurveTo(C[0], C[1], B[0], B[1]); ctx.lineTo(B2[0], B2[1]); ctx.quadraticCurveTo(C2[0], C2[1], A2[0], A2[1]); ctx.closePath(); };
      headShadow(function () { band(); });
      // хвосты: узел справа, два конца 0.45r и 0.3r, бахрома цвета шарфа
      var kx = X(0.2), ky = Y(0.68);
      var tail = function (x0, len, wd, ang) {
        ctx.save(); ctx.translate(x0, ky); ctx.rotate(ang);
        ctx.beginPath(); ctx.moveTo(-wd / 2, 0); ctx.lineTo(wd / 2, 0); ctx.lineTo(wd / 2 + r * 0.02, len); ctx.lineTo(-wd / 2 - r * 0.02, len); ctx.closePath();
        fillStroke(SC, SD);
        if (!sm) {
          ctx.strokeStyle = SS; ctx.lineWidth = lw * 0.8; for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-wd / 2, len * (0.3 + i * 0.24)); ctx.lineTo(wd / 2, len * (0.3 + i * 0.24)); ctx.stroke(); }
          ctx.strokeStyle = SC; ctx.lineWidth = lw * 0.7; for (i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-wd / 2 + wd * (i + 0.5) / 4, len); ctx.lineTo(-wd / 2 + wd * (i + 0.5) / 4, len + r * 0.1); ctx.stroke(); }
        }
        ctx.restore();
      };
      tail(X(0.27), r * 0.58, r * 0.22, -0.2);
      tail(X(0.13), r * 0.38, r * 0.2, 0.34);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * 1.0, 0, TAU); ctx.clip(); // концы заворачиваются за силуэт тела
      band();
      ctx.save(); ctx.clip();
      ctx.fillStyle = vgrad(Y(0.4), Y(1.1), SL, SC); ctx.fillRect(cx - r * 1.2, cy, r * 2.4, r * 1.3);
      if (!sm) {
        ctx.strokeStyle = SS; ctx.lineWidth = r * 0.075; // 5 поперечных изогнутых полос
        for (i = 0; i < 5; i++) { u = 0.1 + i * 0.2; p = quadPt(A[0], A[1], C[0], C[1], B[0], B[1], u); q = quadPt(A2[0], A2[1], C2[0], C2[1], B2[0], B2[1], u); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1] + r * 0.02); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(255,230,220,0.55)'; ctx.lineWidth = r * 0.05; ctx.beginPath(); ctx.moveTo(A[0] + r * 0.2, A[1] + r * 0.1); ctx.quadraticCurveTo(C[0] - r * 0.1, C[1] + r * 0.1, X(0.4), Y(0.64)); ctx.stroke(); // валик сверху
        ctx.fillStyle = 'rgba(80,10,20,0.28)'; ctx.beginPath(); ctx.moveTo(A2[0], A2[1] - r * 0.07); ctx.quadraticCurveTo(C2[0], C2[1] - r * 0.07, B2[0], B2[1] - r * 0.07); ctx.lineTo(B2[0], B2[1] + 3); ctx.lineTo(A2[0], A2[1] + 3); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      band(); ctx.strokeStyle = SD; ctx.lineWidth = lw; ctx.stroke();
      ctx.restore();
      rrect(ctx, kx - r * 0.17, ky - r * 0.15, r * 0.34, r * 0.3, r * 0.1); fillStroke(vgrad(ky - r * 0.15, ky + r * 0.15, SL, SS), SD);
    } else if (id === 'cap') {
      var CB = '#3b7bdc', CL = '#7fb2f5', CD = '#1b3d85';
      var dome = function () { ctx.beginPath(); ctx.moveTo(X(-0.95), Y(-0.44)); ctx.bezierCurveTo(X(-1.06), Y(-1.7), X(1.06), Y(-1.7), X(0.95), Y(-0.44)); ctx.quadraticCurveTo(X(0), Y(-0.3), X(-0.95), Y(-0.44)); ctx.closePath(); };
      var visor = function () { ctx.beginPath(); ctx.moveTo(X(-0.35), Y(-0.5)); ctx.quadraticCurveTo(X(0.5), Y(-0.6), X(1.3), Y(-0.5)); ctx.quadraticCurveTo(X(0.8), Y(-0.16), X(-0.35), Y(-0.5)); ctx.closePath(); };
      var visorTop = function () { ctx.beginPath(); ctx.moveTo(X(-0.3), Y(-0.58)); ctx.quadraticCurveTo(X(0.6), Y(-0.76), X(1.28), Y(-0.52)); ctx.quadraticCurveTo(X(0.7), Y(-0.34), X(-0.3), Y(-0.58)); ctx.closePath(); };
      headShadow(function () { dome(); });
      dome(); fillStroke(vgrad(Y(-1.4), Y(-0.4), CL, CB, X(-0.8), X(0.9)), CD);
      ctx.save(); dome(); ctx.clip();
      ctx.fillStyle = 'rgba(10,30,90,0.3)'; ctx.fillRect(cx - r * 1.2, Y(-0.62), r * 2.4, r * 0.4); // тень на лбу
      if (!sm) {
        ctx.strokeStyle = CD; ctx.lineWidth = lw * 0.7; // 2 шва
        ctx.beginPath(); ctx.moveTo(X(0), Y(-1.42)); ctx.quadraticCurveTo(X(-0.38), Y(-1.0), X(-0.42), Y(-0.4)); ctx.moveTo(X(0), Y(-1.42)); ctx.quadraticCurveTo(X(0.38), Y(-1.0), X(0.42), Y(-0.4)); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(X(-0.6), Y(-1.0), r * 0.22, r * 0.1, -0.9, 0, TAU); ctx.fill(); // блик
      }
      ctx.restore();
      foldedStar(ctx, X(0), Y(-0.92), r * (sm ? 0.3 : 0.24), '#ffffff', CD, lw * 0.5); // светлая передняя панель со звездой
      ctx.beginPath(); ctx.arc(X(0), Y(-1.41), r * 0.08, 0, TAU); fillStroke('#cfe3ff', CD, lw * 0.7); // пуговка
      visor(); fillStroke(vgrad(Y(-0.55), Y(-0.15), '#2e63bd', '#16316f', X(0), X(1)), CD);
    } else if (id === 'bow') {
      var PK = '#ff6fa5', PL = '#ffa8c8', PD = '#a82458', bx = X(0.68), by = Y(-0.84);
      ctx.save(); ctx.translate(bx, by); ctx.rotate(0.3); ctx.scale(0.85, 0.85);
      var loop = function (d) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(d * r * 0.2, -r * 0.4, d * r * 0.7, -r * 0.4, d * r * 0.62, -r * 0.04); ctx.quadraticCurveTo(d * r * 0.55, r * 0.02, d * r * 0.62, r * 0.06); ctx.bezierCurveTo(d * r * 0.7, r * 0.42, d * r * 0.2, r * 0.4, 0, 0); ctx.closePath(); };
      ctx.fillStyle = 'rgba(150,64,10,0.3)'; ctx.save(); ctx.translate(r * 0.04, r * 0.1); loop(-1); ctx.fill(); loop(1); ctx.fill(); ctx.restore();
      // две короткие ленты
      ctx.beginPath(); ctx.moveTo(-r * 0.06, r * 0.1); ctx.lineTo(-r * 0.3, r * 0.34); ctx.lineTo(-r * 0.14, r * 0.38); ctx.lineTo(r * 0.04, r * 0.16); ctx.closePath(); fillStroke(PK, PD);
      ctx.beginPath(); ctx.moveTo(r * 0.06, r * 0.1); ctx.lineTo(r * 0.28, r * 0.36); ctx.lineTo(r * 0.4, r * 0.3); ctx.lineTo(r * 0.0, r * 0.14); ctx.closePath(); fillStroke(PK, PD);
      loop(-1); fillStroke(vgrad(-r * 0.4, r * 0.4, PL, PK, -r * 0.7, r * 0.1), PD);
      loop(1); fillStroke(vgrad(-r * 0.4, r * 0.4, PL, PK, -r * 0.1, r * 0.7), PD);
      if (!sm) { ctx.strokeStyle = PD; ctx.lineWidth = lw * 0.6; for (i = -1; i <= 1; i += 2) { ctx.beginPath(); ctx.moveTo(i * r * 0.14, -r * 0.02); ctx.quadraticCurveTo(i * r * 0.36, -r * 0.1, i * r * 0.5, -r * 0.08); ctx.moveTo(i * r * 0.14, r * 0.04); ctx.quadraticCurveTo(i * r * 0.36, r * 0.12, i * r * 0.5, r * 0.1); ctx.stroke(); } }
      rrect(ctx, -r * 0.14, -r * 0.16, r * 0.28, r * 0.32, r * 0.1); fillStroke(vgrad(-r * 0.16, r * 0.16, PL, '#e0457f', -r * 0.14, r * 0.14), PD);
      ctx.restore();
    } else if (id === 'glasses') {
      var FR = sm ? '#3a2410' : '#6b3b1a', lx = 0.4, ly = -0.13, lr = 0.27, fw = sm ? Math.max(2, r * 0.17) : Math.max(1.4, r * 0.07);
      for (i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.arc(X(i * lx), Y(ly), r * lr, 0, TAU); ctx.fillStyle = 'rgba(200,232,255,0.06)'; ctx.fill();
        ctx.strokeStyle = FR; ctx.lineWidth = fw; ctx.stroke();
        if (!sm) {
          ctx.strokeStyle = '#a9672f'; ctx.lineWidth = fw * 0.45; ctx.beginPath(); ctx.arc(X(i * lx), Y(ly), r * lr, 3.6, 4.6); ctx.stroke(); // крапинка панциря
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, r * 0.05); ctx.beginPath(); ctx.moveTo(X(i * lx - 0.2), Y(ly - 0.09)); ctx.lineTo(X(i * lx - 0.12), Y(ly - 0.19)); ctx.stroke(); // косой блик, не над зрачком
        }
      }
      ctx.strokeStyle = FR; ctx.lineWidth = fw; ctx.beginPath(); ctx.moveTo(X(-0.13), Y(ly - 0.02)); ctx.quadraticCurveTo(X(0), Y(ly - 0.12), X(0.13), Y(ly - 0.02));
      ctx.moveTo(X(-lx - lr), Y(ly - 0.05)); ctx.lineTo(X(-0.97), Y(ly - 0.07)); ctx.moveTo(X(lx + lr), Y(ly - 0.05)); ctx.lineTo(X(0.97), Y(ly - 0.07)); ctx.stroke();
    } else if (id === 'beanie') {
      var BT = '#2aa6a8', BL = '#6fd6d2', BD = '#0f5c66', CW = '#fff1d6', CS = '#d7b98a';
      var dm = function () { ctx.beginPath(); ctx.moveTo(X(-0.94), Y(-0.55)); ctx.bezierCurveTo(X(-1.08), Y(-1.7), X(1.08), Y(-1.7), X(0.94), Y(-0.55)); ctx.closePath(); };
      var cuff = function () { ctx.beginPath(); ctx.moveTo(X(-1.0), Y(-0.78)); ctx.quadraticCurveTo(X(0), Y(-0.56), X(1.0), Y(-0.78)); ctx.lineTo(X(0.96), Y(-0.5)); ctx.quadraticCurveTo(X(0), Y(-0.2), X(-0.96), Y(-0.5)); ctx.closePath(); };
      headShadow(function () { dm(); cuff(); });
      dm(); fillStroke(vgrad(Y(-1.5), Y(-0.6), BL, BT, X(-0.8), X(0.9)), BD);
      if (!sm) {
        ctx.save(); dm(); ctx.clip(); ctx.strokeStyle = 'rgba(15,92,102,0.45)'; ctx.lineWidth = lw * 0.6;
        for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(X(-1.0), Y(-0.9 - i * 0.16)); ctx.quadraticCurveTo(X(0), Y(-0.6 - i * 0.16), X(1.0), Y(-0.9 - i * 0.16)); ctx.stroke(); }
        ctx.restore();
      }
      cuff(); fillStroke(vgrad(Y(-0.8), Y(-0.25), '#ffffff', CW, X(-1), X(1)), CS);
      if (!sm) { ctx.strokeStyle = CS; ctx.lineWidth = lw * 0.6; for (i = 0; i < 9; i++) { u = (i + 0.5) / 9; p = quadPt(X(-1.0), Y(-0.78), X(0), Y(-0.56), X(1.0), Y(-0.78), u); q = quadPt(X(-0.96), Y(-0.5), X(0), Y(-0.2), X(0.96), Y(-0.5), u); ctx.beginPath(); ctx.moveTo(p[0], p[1] + r * 0.03); ctx.lineTo(q[0], q[1] - r * 0.03); ctx.stroke(); } }
      // пушистый помпон
      var pr = r * 0.27, px0 = X(0), py0 = Y(-1.38);
      ctx.beginPath(); for (i = 0; i < 9; i++) { var aa = i / 9 * TAU, ab = (i + 0.5) / 9 * TAU, ac = (i + 1) / 9 * TAU; if (i === 0) ctx.moveTo(px0 + Math.cos(aa) * pr * 0.9, py0 + Math.sin(aa) * pr * 0.9); ctx.quadraticCurveTo(px0 + Math.cos(ab) * pr * 1.28, py0 + Math.sin(ab) * pr * 1.28, px0 + Math.cos(ac) * pr * 0.9, py0 + Math.sin(ac) * pr * 0.9); } ctx.closePath();
      fillStroke(vgrad(py0 - pr, py0 + pr, '#ffffff', CW, px0 - pr, px0 + pr), CS);
    } else if (id === 'crown') {
      var GL = '#ffe680', GM = '#ffc928', GD = '#b07a08', GO = '#6e4a05';
      var back = function () { ctx.beginPath(); ctx.moveTo(X(-0.5), Y(-0.9)); ctx.lineTo(X(-0.4), Y(-1.4)); ctx.lineTo(X(-0.2), Y(-1.12)); ctx.lineTo(X(0.2), Y(-1.12)); ctx.lineTo(X(0.4), Y(-1.4)); ctx.lineTo(X(0.5), Y(-0.9)); ctx.closePath(); };
      var front = function () { ctx.beginPath(); ctx.moveTo(X(-0.58), Y(-0.62)); ctx.lineTo(X(-0.66), Y(-1.38)); ctx.lineTo(X(-0.32), Y(-1.06)); ctx.lineTo(X(0), Y(-1.5)); ctx.lineTo(X(0.32), Y(-1.06)); ctx.lineTo(X(0.66), Y(-1.38)); ctx.lineTo(X(0.58), Y(-0.62)); ctx.quadraticCurveTo(X(0), Y(-0.4), X(-0.58), Y(-0.62)); ctx.closePath(); };
      headShadow(function () { front(); });
      back(); fillStroke(GD, GO);
      front(); fillStroke(vgrad(Y(-1.5), Y(-0.5), GL, GM, X(-0.6), X(0.6)), GO);
      ctx.save(); front(); ctx.clip();
      ctx.beginPath(); ctx.moveTo(X(-0.6), Y(-0.86)); ctx.quadraticCurveTo(X(0), Y(-0.66), X(0.6), Y(-0.86)); ctx.lineTo(X(0.6), Y(-0.4)); ctx.lineTo(X(-0.6), Y(-0.4)); ctx.closePath(); ctx.fillStyle = vgrad(Y(-0.8), Y(-0.4), '#e5a613', '#b07a08'); ctx.fill(); // нижний обод (двойной)
      ctx.strokeStyle = GO; ctx.lineWidth = lw * 0.7; ctx.beginPath(); ctx.moveTo(X(-0.6), Y(-0.86)); ctx.quadraticCurveTo(X(0), Y(-0.66), X(0.6), Y(-0.86)); ctx.stroke();
      if (!sm) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(X(-0.5), Y(-1.2)); ctx.lineTo(X(-0.5), Y(-1.0)); ctx.stroke(); }
      ctx.restore();
      front(); ctx.strokeStyle = GO; ctx.lineWidth = lw; ctx.stroke();
      // шарики на зубцах
      var pts = [[-0.66, -1.38, 0.09], [0, -1.5, 0.11], [0.66, -1.38, 0.09]];
      for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(X(pts[i][0]), Y(pts[i][1] - 0.04), r * pts[i][2], 0, TAU); fillStroke(vgrad(Y(pts[i][1] - 0.15), Y(pts[i][1] + 0.05), '#fff3b0', GM, X(pts[i][0] - 0.1), X(pts[i][0] + 0.1)), GO, lw * 0.8); }
      // огранённые камни
      var gem = function (gx, gy, gr, c1, c2) {
        ctx.beginPath(); ctx.moveTo(X(gx), Y(gy - gr)); ctx.lineTo(X(gx + gr * 0.85), Y(gy)); ctx.lineTo(X(gx), Y(gy + gr)); ctx.lineTo(X(gx - gr * 0.85), Y(gy)); ctx.closePath(); fillStroke(c1, GO, lw * 0.8);
        if (!sm) { ctx.beginPath(); ctx.moveTo(X(gx), Y(gy - gr)); ctx.lineTo(X(gx + gr * 0.85), Y(gy)); ctx.lineTo(X(gx), Y(gy)); ctx.closePath(); ctx.fillStyle = c2; ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(X(gx - gr * 0.3), Y(gy - gr * 0.3), r * 0.025, 0, TAU); ctx.fill(); }
      };
      gem(0, -0.77, 0.15, '#e5484d', '#ff9aa0');
      if (!sm) { gem(-0.36, -0.74, 0.1, '#3b82f6', '#9cc4ff'); gem(0.36, -0.74, 0.1, '#3b82f6', '#9cc4ff'); }
    } else if (id === 'wizard') {
      var WP = '#6a4fd0', WL = '#9a82f0', WD = '#2c1c77', WB = '#4a34a8';
      var brim = function () { ctx.beginPath(); for (i = 0; i <= 24; i++) { var a2 = i / 24 * TAU, wob = 1 + 0.05 * Math.sin(a2 * 3); ctx.lineTo(X(Math.cos(a2) * 1.12 * wob), Y(-0.68 + Math.sin(a2) * 0.26 * wob)); } ctx.closePath(); };
      var cone = function () { ctx.beginPath(); ctx.moveTo(X(-0.58), Y(-0.7)); ctx.bezierCurveTo(X(-0.55), Y(-1.15), X(-0.2), Y(-1.35), X(0.05), Y(-1.55)); ctx.quadraticCurveTo(X(0.4), Y(-1.58), X(0.78), Y(-1.98)); ctx.quadraticCurveTo(X(0.62), Y(-1.5), X(0.44), Y(-1.3)); ctx.bezierCurveTo(X(0.5), Y(-1.1), X(0.54), Y(-0.9), X(0.58), Y(-0.7)); ctx.quadraticCurveTo(X(0), Y(-0.48), X(-0.58), Y(-0.7)); ctx.closePath(); };
      headShadow(function () { brim(); });
      brim(); fillStroke(vgrad(Y(-0.95), Y(-0.45), WB, '#3a2886', X(-1), X(1)), WD);
      cone(); fillStroke(vgrad(Y(-1.9), Y(-0.6), WL, WP, X(-0.7), X(0.8)), WD);
      ctx.save(); cone(); ctx.clip(); // полоса с золотой пряжкой
      ctx.fillStyle = '#2f2090'; ctx.beginPath(); ctx.moveTo(X(-0.8), Y(-0.92)); ctx.quadraticCurveTo(X(0), Y(-0.7), X(0.8), Y(-0.92)); ctx.lineTo(X(0.8), Y(-0.64)); ctx.quadraticCurveTo(X(0), Y(-0.42), X(-0.8), Y(-0.64)); ctx.closePath(); ctx.fill();
      ctx.restore();
      rrect(ctx, X(-0.13), Y(-0.86), r * 0.26, r * 0.2, r * 0.04); fillStroke(vgrad(Y(-0.86), Y(-0.66), '#ffe680', '#e0a010', X(-0.1), X(0.1)), '#7a5000', lw * 0.7);
      foldedStar(ctx, X(0.06), Y(-1.22), r * (sm ? 0.3 : 0.25), '#ffd23f', '#8a5a00', lw * 0.7);
      if (!sm) { foldedStar(ctx, X(-0.3), Y(-1.0), r * 0.1, '#fff3b0', '#8a5a00', lw * 0.5); foldedStar(ctx, X(0.34), Y(-1.04), r * 0.08, '#fff3b0', '#8a5a00', lw * 0.5); }
    } else if (id === 'flowers') {
      var FLW = ['#ffffff', '#ff8fb8', '#8fc8ff', '#ff8fb8', '#ffffff'], FLD = ['#c9ccd6', '#c24f7c', '#4f86c2', '#c24f7c', '#c9ccd6'], fa = [1.2, 1.35, 1.5, 1.65, 1.8], fk, ang, fx, fy, fr, pp;
      for (fk = 0; fk < 5 && !sm; fk++) { // листья между цветами
        ang = (fa[fk] + 0.075) * Math.PI; if (fk === 4) break; fx = X(Math.cos(ang) * 0.99); fy = Y(Math.sin(ang) * 0.99);
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(ang + Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.16, r * 0.07, 0, 0, TAU); fillStroke('#4cae5c', '#25692f', lw * 0.7); ctx.restore();
      }
      for (fk = 0; fk < 5; fk++) {
        ang = fa[fk] * Math.PI; fr = r * (fk === 2 ? 0.23 : 0.17); fx = X(Math.cos(ang) * 0.99); fy = Y(Math.sin(ang) * 0.99);
        if (sm) { ctx.beginPath(); ctx.arc(fx, fy, fr * 0.95, 0, TAU); fillStroke(FLW[fk], FLD[fk], lw); continue; }
        for (pp = 0; pp < 5; pp++) { var pa = pp / 5 * TAU + ang; ctx.beginPath(); ctx.arc(fx + Math.cos(pa) * fr * 0.6, fy + Math.sin(pa) * fr * 0.6, fr * 0.5, 0, TAU); fillStroke(FLW[fk], FLD[fk], lw * 0.8); }
        ctx.beginPath(); ctx.arc(fx, fy, fr * 0.36, 0, TAU); fillStroke('#fff3c2', '#d9a8b0', lw * 0.6);
      }
    } else if (id === 'headphones') {
      var HM = '#5fd9c4', HD = '#1d6f66', HB = '#454b66';
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.07, Math.PI * 1.04, Math.PI * 1.96); ctx.strokeStyle = '#20243a'; ctx.lineWidth = r * 0.2; ctx.stroke();
      ctx.strokeStyle = HB; ctx.lineWidth = r * 0.11; ctx.stroke();
      if (!sm) { ctx.beginPath(); ctx.arc(cx, cy, r * 1.07, Math.PI * 1.2, Math.PI * 1.5); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = r * 0.04; ctx.stroke(); }
      for (i = -1; i <= 1; i += 2) {
        ctx.beginPath(); ctx.ellipse(X(i * 1.04), Y(-0.02), r * 0.24, r * 0.33, 0, 0, TAU); fillStroke(vgrad(Y(-0.35), Y(0.3), '#9cf5e4', HM, X(i * 0.8), X(i * 1.3)), HD);
        if (!sm) { ctx.beginPath(); ctx.ellipse(X(i * 1.0), Y(-0.02), r * 0.13, r * 0.21, 0, 0, TAU); ctx.fillStyle = 'rgba(20,90,82,0.55)'; ctx.fill(); ctx.beginPath(); ctx.ellipse(X(i * 1.07 - 0.04), Y(-0.16), r * 0.05, r * 0.09, 0.3, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill(); }
      }
    } else if (id === 'pirate') {
      var PB = '#2f4a9a', PL = '#6a8ee0', PD = '#0f1a40', GD = '#f2c230', GOL = '#8a6a10';
      var tri = function () {
        ctx.beginPath(); ctx.moveTo(X(-1.18), Y(-0.72)); ctx.lineTo(X(-1.24), Y(-1.04)); ctx.quadraticCurveTo(X(-0.95), Y(-0.84), X(-0.62), Y(-0.88));
        ctx.bezierCurveTo(X(-0.64), Y(-1.2), X(-0.45), Y(-1.35), X(0), Y(-1.35)); ctx.bezierCurveTo(X(0.45), Y(-1.35), X(0.64), Y(-1.2), X(0.62), Y(-0.88));
        ctx.quadraticCurveTo(X(0.95), Y(-0.84), X(1.24), Y(-1.04)); ctx.lineTo(X(1.18), Y(-0.72)); ctx.quadraticCurveTo(X(0), Y(-0.4), X(-1.18), Y(-0.72)); ctx.closePath();
      };
      headShadow(function () { tri(); });
      tri(); fillStroke(vgrad(Y(-1.4), Y(-0.5), PL, PB, X(-0.9), X(0.9)), PD);
      if (!sm) { ctx.save(); tri(); ctx.clip(); ctx.strokeStyle = 'rgba(15,26,64,0.55)'; ctx.lineWidth = lw * 0.8; // складки
        ctx.beginPath(); ctx.moveTo(X(-0.3), Y(-1.3)); ctx.quadraticCurveTo(X(-0.45), Y(-1.0), X(-0.62), Y(-0.7)); ctx.moveTo(X(0.3), Y(-1.3)); ctx.quadraticCurveTo(X(0.45), Y(-1.0), X(0.62), Y(-0.7)); ctx.moveTo(X(-0.9), Y(-0.9)); ctx.quadraticCurveTo(X(-0.95), Y(-0.8), X(-1.0), Y(-0.7)); ctx.moveTo(X(0.9), Y(-0.9)); ctx.quadraticCurveTo(X(0.95), Y(-0.8), X(1.0), Y(-0.7)); ctx.stroke();
        ctx.strokeStyle = 'rgba(190,210,255,0.5)'; ctx.beginPath(); ctx.moveTo(X(-0.2), Y(-1.28)); ctx.quadraticCurveTo(X(-0.28), Y(-1.1), X(-0.36), Y(-0.95)); ctx.stroke(); ctx.restore(); }
      tri(); ctx.strokeStyle = PD; ctx.lineWidth = lw; ctx.stroke();
      ctx.strokeStyle = GD; ctx.lineWidth = r * 0.1; // золотая кайма только по верхнему краю отворота (не замкнута)
      ctx.beginPath(); ctx.moveTo(X(-1.24), Y(-1.04)); ctx.quadraticCurveTo(X(-0.95), Y(-0.84), X(-0.62), Y(-0.88)); ctx.moveTo(X(1.24), Y(-1.04)); ctx.quadraticCurveTo(X(0.95), Y(-0.84), X(0.62), Y(-0.88)); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = PD; ctx.lineWidth = lw * 0.5; // эмблема: белый след лапы
      ctx.beginPath(); ctx.ellipse(X(0), Y(sm ? -0.92 : -0.9), r * (sm ? 0.24 : 0.2), r * (sm ? 0.18 : 0.15), 0, 0, TAU); ctx.fill();
      if (!sm) { for (i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(X(i * 0.22), Y(-1.1 + Math.abs(i) * 0.05), r * 0.075, 0, TAU); ctx.fill(); } }
    } else if (id === 'cape') {
      var CV = '#e0393e', CVL = '#f0686b', CVD = '#7d1420'; // узкая лента и звезда-застёжка на груди
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * 1.04, 0, TAU); ctx.clip();
      ctx.beginPath(); ctx.moveTo(X(-1.02), Y(0.6)); ctx.quadraticCurveTo(X(0), Y(0.92), X(1.02), Y(0.6)); ctx.lineTo(X(1.02), Y(0.76)); ctx.quadraticCurveTo(X(0), Y(1.08), X(-1.02), Y(0.76)); ctx.closePath();
      fillStroke(vgrad(Y(0.6), Y(1.0), CVL, CV, X(-0.5), X(0.5)), CVD);
      ctx.restore();
      foldedStar(ctx, X(0), Y(0.84), r * (sm ? 0.24 : 0.19), '#ffd23f', '#8a5a00', lw * 0.8); // застёжка-звезда
    } else if (id === 'santa') {
      var SR = '#d92b3a', SRL = '#f46b6b', SRD = '#6e0c1c', SF = '#ffffff', SFD = '#c3c8d8';
      var scone = function () {
        ctx.beginPath(); ctx.moveTo(X(0.92), Y(-0.72)); ctx.quadraticCurveTo(X(0.7), Y(-1.1), X(0.3), Y(-1.5)); ctx.quadraticCurveTo(X(-0.45), Y(-1.7), X(-0.95), Y(-1.1));
        ctx.quadraticCurveTo(X(-1.32), Y(-0.85), X(-1.22), Y(-0.32)); ctx.quadraticCurveTo(X(-1.2), Y(-0.08), X(-1.05), Y(0.0)); ctx.quadraticCurveTo(X(-0.98), Y(-0.2), X(-0.85), Y(-0.6)); ctx.lineTo(X(-0.5), Y(-0.72)); ctx.quadraticCurveTo(X(0), Y(-0.58), X(0.92), Y(-0.72)); ctx.closePath();
      };
      var sfur = function () { ctx.beginPath(); ctx.moveTo(X(-1.04), Y(-0.76)); ctx.quadraticCurveTo(X(0), Y(-0.58), X(1.04), Y(-0.76)); ctx.lineTo(X(1.0), Y(-0.46)); ctx.quadraticCurveTo(X(0), Y(-0.2), X(-1.0), Y(-0.46)); ctx.closePath(); };
      headShadow(function () { scone(); sfur(); });
      scone(); fillStroke(vgrad(Y(-1.4), Y(-0.5), SRL, SR, X(-0.8), X(0.9)), SRD);
      if (!sm) { ctx.save(); scone(); ctx.clip(); ctx.strokeStyle = 'rgba(110,12,28,0.5)'; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(X(0.1), Y(-1.28)); ctx.quadraticCurveTo(X(-0.35), Y(-1.0), X(-0.7), Y(-0.9)); ctx.stroke(); ctx.restore(); }
      sfur(); fillStroke(vgrad(Y(-0.8), Y(-0.25), SF, SFD, X(-1), X(1)), SFD);
      var ppx = X(-1.1), ppy = Y(0.04), ppr = r * (sm ? 0.22 : 0.2);
      ctx.beginPath(); for (i = 0; i < 9; i++) { var q1 = i / 9 * TAU, q2 = (i + 0.5) / 9 * TAU, q3 = (i + 1) / 9 * TAU; if (i === 0) ctx.moveTo(ppx + Math.cos(q1) * ppr * 0.9, ppy + Math.sin(q1) * ppr * 0.9); ctx.quadraticCurveTo(ppx + Math.cos(q2) * ppr * 1.3, ppy + Math.sin(q2) * ppr * 1.3, ppx + Math.cos(q3) * ppr * 0.9, ppy + Math.sin(q3) * ppr * 0.9); } ctx.closePath();
      fillStroke(vgrad(ppy - ppr, ppy + ppr, '#ffffff', SFD, ppx - ppr, ppx + ppr), SFD);
    } else if (id === 'astronaut') { // спереди: лёгкая заливка по краю, блики, обод у шеи
      var AW = '#f4f7ff', AWD = '#7d8bb0';
      ctx.save(); ctx.beginPath(); ctx.rect(cx - r * 2, cy - r * 2.2, r * 4, r * 2.82); ctx.clip();
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.22, r * 1.38, 0, TAU); g = ctx.createRadialGradient(cx, cy - r * 0.22, r * 1.0, cx, cy - r * 0.22, r * 1.38); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.16)'); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#8fb0d8'; ctx.lineWidth = Math.max(1.6, r * 0.07); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy - r * 0.22, r * 1.22, Math.PI * 1.12, Math.PI * 1.45); ctx.lineWidth = Math.max(1.4, r * 0.1); ctx.stroke(); // большой блик слева сверху
      if (!sm) { ctx.beginPath(); ctx.arc(cx, cy - r * 0.22, r * 1.22, Math.PI * 1.62, Math.PI * 1.7); ctx.lineWidth = r * 0.06; ctx.stroke(); } // малый блик справа
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.72, r * 1.2, r * 0.22, 0, 0.03 * Math.PI, 0.97 * Math.PI); ctx.strokeStyle = AWD; ctx.lineWidth = r * 0.26; ctx.stroke();
      ctx.strokeStyle = AW; ctx.lineWidth = r * 0.19; ctx.stroke();
      ctx.strokeStyle = '#e5484d'; ctx.lineWidth = r * 0.06; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(0.55), Y(-1.4)); ctx.lineTo(X(0.62), Y(-1.64)); ctx.strokeStyle = '#7d8bb0'; ctx.lineWidth = lw * 1.3; ctx.stroke(); // короткая антенна
      ctx.beginPath(); ctx.arc(X(0.62), Y(-1.66), r * 0.07, 0, TAU); fillStroke('#ff5a5f', '#8a1a22', lw * 0.7);
    } else if (id === 'star') {
      var PW = '#dbe8ff', PB = '#8fb0ff', PD2 = '#3a4f8a';
      var arcB = function (wd, col) { ctx.beginPath(); ctx.arc(cx, cy, r * 0.97, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.stroke(); };
      var base = [[-0.55, -0.8], [0.55, -0.8]], tip = [[-0.82, -1.35], [0.82, -1.4]];
      for (i = 0; i < (sm ? 0 : 2); i++) { // мягкое свечение
        g = ctx.createRadialGradient(X(tip[i][0]), Y(tip[i][1]), 0, X(tip[i][0]), Y(tip[i][1]), r * 0.5); g.addColorStop(0, 'rgba(190,215,255,0.55)'); g.addColorStop(1, 'rgba(190,215,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(tip[i][0]), Y(tip[i][1]), r * 0.5, 0, TAU); ctx.fill();
      }
      for (i = 0; i < 2; i++) { // пружинки
        var sx = X(base[i][0]), sy = Y(base[i][1]), ex = X(tip[i][0]), ey = Y(tip[i][1]), n = sm ? 1 : 4, k;
        ctx.beginPath(); ctx.moveTo(sx, sy);
        for (k = 1; k <= n * 2; k++) { u = k / (n * 2); ctx.lineTo(sx + (ex - sx) * u + ((k % 2) ? 1 : -1) * r * (sm ? 0 : 0.1), sy + (ey - sy) * u); }
        ctx.strokeStyle = PD2; ctx.lineWidth = lw * 1.7; ctx.stroke(); ctx.strokeStyle = PB; ctx.lineWidth = lw * 0.8; ctx.stroke();
      }
      arcB(r * (sm ? 0.24 : 0.17), PD2); arcB(r * (sm ? 0.12 : 0.09), PW); // обруч по форме головы
      for (i = 0; i < 2; i++) { g = ctx.createRadialGradient(X(tip[i][0] - 0.08), Y(tip[i][1] - 0.1), 0, X(tip[i][0]), Y(tip[i][1]), r * 0.34); g.addColorStop(0, '#ffffff'); g.addColorStop(1, PB); foldedStar(ctx, X(tip[i][0]), Y(tip[i][1]), r * (sm ? 0.4 : 0.32), sm ? '#ffffff' : g, PD2, lw * (sm ? 1.3 : 1)); }
      if (!sm) {
        ctx.fillStyle = '#ffffff';
        var sp = [[-0.2, -1.6, 0.07], [0.3, -1.66, 0.06], [-1.2, -1.1, 0.06], [1.2, -1.15, 0.07]];
        for (i = 0; i < 4; i++) { var s0 = sp[i], d = s0[2]; ctx.beginPath(); ctx.moveTo(X(s0[0]), Y(s0[1] - d * 2)); ctx.lineTo(X(s0[0] + d * 0.5), Y(s0[1] - d * 0.5)); ctx.lineTo(X(s0[0] + d * 2), Y(s0[1])); ctx.lineTo(X(s0[0] + d * 0.5), Y(s0[1] + d * 0.5)); ctx.lineTo(X(s0[0]), Y(s0[1] + d * 2)); ctx.lineTo(X(s0[0] - d * 0.5), Y(s0[1] + d * 0.5)); ctx.lineTo(X(s0[0] - d * 2), Y(s0[1])); ctx.lineTo(X(s0[0] - d * 0.5), Y(s0[1] - d * 0.5)); ctx.closePath(); ctx.fill(); }
      }
    }
    ctx.restore();
  }


  // панда: та же конструкция, что у лисы; тёмный #2F3542, бирюзовый платочек
  function pandaBody(ctx, cx, cy, r, mood, noShadow) {
    var happy = mood === 'happy', W = '#f7f7f2', K = '#2f3542', K2 = '#4a5263', EY = '#15181f', TL = '#2ec4b6', TD = '#14867c', sd, g, i, sm = r < 11, lw = Math.max(1.3, r * 0.075);
    if (!noShadow) { ctx.fillStyle = 'rgba(25,15,5,0.24)'; ctx.beginPath(); ctx.ellipse(cx + r * 0.2, cy + r * 1.12, r * 0.95, r * 0.27, 0, 0, TAU); ctx.fill(); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function dg(x0, y0, x1, y1) { var gg = ctx.createLinearGradient(x0, y0, x1, y1); gg.addColorStop(0, K2); gg.addColorStop(1, '#222733'); return gg; }
    // светлый тонкий ореол у тёмных частей (читаемость на тёмных мирах)
    ctx.save(); ctx.shadowColor = 'rgba(255,255,255,0.5)'; ctx.shadowBlur = Math.max(2, r * 0.14);
    ctx.fillStyle = dg(cx - r, cy + r * 0.8, cx + r, cy + r * 1.2);
    ctx.beginPath(); ctx.ellipse(cx - r * 0.42, cy + r * 0.98, r * 0.3, r * 0.2, 0, 0, TAU); ctx.ellipse(cx + r * 0.42, cy + r * 0.98, r * 0.3, r * 0.2, 0, 0, TAU); ctx.fill();
    for (sd = -1; sd <= 1; sd += 2) { // уши
      g = ctx.createRadialGradient(cx + sd * r * 0.72, cy - r * 0.9, 0, cx + sd * r * 0.8, cy - r * 0.72, r * 0.42); g.addColorStop(0, K2); g.addColorStop(1, K);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + sd * r * 0.8, cy - r * 0.72, r * 0.38, 0, TAU); ctx.fill();
    }
    ctx.restore();
    for (sd = -1; sd <= 1; sd += 2) { ctx.fillStyle = '#5d7378'; ctx.beginPath(); ctx.arc(cx + sd * r * 0.8, cy - r * 0.7, r * 0.2, 0, TAU); ctx.fill(); }
    // белый хвостик сзади
    ctx.save(); ctx.fillStyle = 'rgba(20,24,34,0.22)'; ctx.beginPath(); ctx.arc(cx + r * 0.92, cy + r * 0.84, r * 0.24, 0, TAU); ctx.fill(); ctx.restore(); // мягкая тень под хвостом
    g = ctx.createRadialGradient(cx + r * 0.85, cy + r * 0.68, 0, cx + r * 0.9, cy + r * 0.76, r * 0.26); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ece8dc');
    ctx.fillStyle = g; ctx.strokeStyle = K; ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.arc(cx + r * 0.9, cy + r * 0.76, r * 0.24, 0, TAU); ctx.fill(); ctx.stroke(); // пушистый шарик, наполовину за телом
    if (happy) { // поднятые руки
      for (sd = -1; sd <= 1; sd += 2) {
        var sx = cx + sd * r * 0.6, sy = cy + r * 0.18, hx = cx + sd * r * 1.24, hy = cy - r * 0.82, dx = hx - sx, dy = hy - sy, dl = Math.sqrt(dx * dx + dy * dy), nx = -dy / dl, ny = dx / dl;
        ctx.beginPath(); ctx.moveTo(sx + nx * r * 0.27, sy + ny * r * 0.27); ctx.lineTo(hx + nx * r * 0.15, hy + ny * r * 0.15); ctx.lineTo(hx - nx * r * 0.15, hy - ny * r * 0.15); ctx.lineTo(sx - nx * r * 0.27, sy - ny * r * 0.27); ctx.closePath();
        ctx.fillStyle = dg(sx, sy, hx, hy); ctx.fill();
        ctx.beginPath(); ctx.arc(hx, hy, r * 0.23, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7a6a78'; ctx.beginPath(); ctx.ellipse(hx, hy + r * 0.05, r * 0.09, r * 0.07, 0, 0, TAU); ctx.fill();
        if (!sm) { for (i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(hx + i * r * 0.1, hy - r * 0.07, r * 0.035, 0, TAU); ctx.fill(); } }
      }
    }
    // голова: белый шар, контур тоньше
    g = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.45, r * 0.1, cx, cy, r * 1.08);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, W); g.addColorStop(1, '#d6d6cf');
    ctx.fillStyle = g; ctx.strokeStyle = K; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
    // чёрная полоса через плечи
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.99, 0, TAU); ctx.clip();
    ctx.beginPath(); ctx.moveTo(cx - r * 1.1, cy + r * 0.5); ctx.quadraticCurveTo(cx, cy + r * 0.76, cx + r * 1.1, cy + r * 0.5); ctx.lineTo(cx + r * 1.1, cy + r * 1.1); ctx.lineTo(cx - r * 1.1, cy + r * 1.1); ctx.closePath();
    ctx.fillStyle = dg(cx - r, cy + r * 0.5, cx + r * 0.5, cy + r * 1.1); ctx.fill();
    ctx.restore();
    // платочек: бирюзовый треугольник с узелком
    ctx.beginPath(); ctx.moveTo(cx - r * 0.66, cy + r * 0.5); ctx.quadraticCurveTo(cx, cy + r * 0.72, cx + r * 0.66, cy + r * 0.5); ctx.quadraticCurveTo(cx + r * 0.3, cy + r * 0.78, cx + r * 0.04, cy + r * 1.06); ctx.quadraticCurveTo(cx - r * 0.3, cy + r * 0.78, cx - r * 0.66, cy + r * 0.5); ctx.closePath();
    g = ctx.createLinearGradient(cx - r * 0.5, cy + r * 0.5, cx + r * 0.4, cy + r * 1.0); g.addColorStop(0, '#6fe6da'); g.addColorStop(1, TL);
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = TD; ctx.lineWidth = lw * 0.9; ctx.stroke();
    if (!sm) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(cx - r * 0.2 + i * r * 0.2, cy + r * (0.72 + (i === 1 ? 0.14 : 0.02)), r * 0.035, 0, TAU); ctx.fill(); } }
    ctx.fillStyle = TL; ctx.strokeStyle = TD; ctx.lineWidth = lw * 0.8; for (sd = -1; sd <= 1; sd += 2) { ctx.beginPath(); ctx.moveTo(cx + r * 0.62, cy + r * 0.56); ctx.quadraticCurveTo(cx + r * (0.62 + sd * 0.1), cy + r * 0.74, cx + r * (0.62 + sd * 0.17), cy + r * 0.8); ctx.quadraticCurveTo(cx + r * (0.62 + sd * 0.26), cy + r * 0.66, cx + r * 0.62, cy + r * 0.56); ctx.closePath(); ctx.fill(); ctx.stroke(); } // два коротких лепестка
    ctx.beginPath(); ctx.ellipse(cx + r * 0.62, cy + r * 0.55, r * 0.1, r * 0.075, 0, 0, TAU); ctx.fillStyle = "#4fd9cb"; ctx.fill(); ctx.stroke(); // узелок: овал
    // пятна-капли вокруг глаз: наклон 22 градуса, внешний край вниз
    for (sd = -1; sd <= 1; sd += 2) {
      ctx.save(); ctx.translate(cx + sd * r * 0.4, cy - r * 0.08); ctx.rotate(-sd * 0.4);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.31); g.addColorStop(0, '#2f3542'); g.addColorStop(0.96, "#363d4c"); g.addColorStop(1, "rgba(54,61,76,0.0)");
      ctx.scale(0.8, 1.05); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.31, 0, TAU); ctx.fill(); ctx.restore();
    }
    // кремовая мордочка, нос, рот
    g = ctx.createRadialGradient(cx, cy + r * 0.28, 0, cx, cy + r * 0.28, r * 0.38); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#f6efe2');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.3, r * 0.35, r * 0.24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = EY; ctx.beginPath(); ctx.moveTo(cx - r * 0.12, cy + r * 0.1); ctx.quadraticCurveTo(cx, cy + r * 0.06, cx + r * 0.12, cy + r * 0.1); ctx.quadraticCurveTo(cx + r * 0.1, cy + r * 0.2, cx, cy + r * 0.23); ctx.quadraticCurveTo(cx - r * 0.1, cy + r * 0.2, cx - r * 0.12, cy + r * 0.1); ctx.fill();
    if (!sm) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(cx - r * 0.04, cy + r * 0.11, r * 0.035, r * 0.02, 0, 0, TAU); ctx.fill(); }
    if (happy) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, r * 0.1);
      ctx.beginPath(); ctx.arc(cx - r * 0.4, cy - r * 0.06, r * 0.14, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + r * 0.4, cy - r * 0.06, r * 0.14, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#7a1f2f'; ctx.beginPath(); ctx.arc(cx, cy + r * 0.26, r * 0.2, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8a9a'; ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.43, r * 0.1, r * 0.06, 0, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = EY; ctx.beginPath(); ctx.ellipse(cx - r * 0.4, cy - r * 0.12, r * 0.15, r * 0.19, 0, 0, TAU); ctx.ellipse(cx + r * 0.4, cy - r * 0.12, r * 0.15, r * 0.19, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - r * 0.46, cy - r * 0.2, r * 0.06, 0, TAU); ctx.arc(cx + r * 0.34, cy - r * 0.2, r * 0.06, 0, TAU); ctx.fill();
      if (!sm) { ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.06, r * 0.03, 0, TAU); ctx.arc(cx + r * 0.45, cy - r * 0.06, r * 0.03, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = EY; ctx.lineWidth = Math.max(1.2, r * 0.07); ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.23); ctx.lineTo(cx, cy + r * 0.28); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - r * 0.09, cy + r * 0.28, r * 0.09, 0.1 * Math.PI, 0.8 * Math.PI); ctx.arc(cx + r * 0.09, cy + r * 0.28, r * 0.09, 0.2 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    }
    if (!happy) { // лапки спереди на животе (подушечки не рисуем)
      for (sd = -1; sd <= 1; sd += 2) { ctx.fillStyle = dg(cx - r, cy + r * 0.6, cx + r, cy + r * 1.0); ctx.beginPath(); ctx.ellipse(cx + sd * r * 0.68, cy + r * 0.76, r * 0.2, r * 0.17, sd * 0.3, 0, TAU); ctx.fill(); ctx.strokeStyle = "#8a93a6"; ctx.lineWidth = Math.max(1, r * 0.05); ctx.beginPath(); ctx.ellipse(cx + sd * r * 0.68, cy + r * 0.76, r * 0.2, r * 0.17, sd * 0.3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        if (!sm) { ctx.fillStyle = '#6b6272'; for (i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(cx + sd * r * 0.68 + i * r * 0.08, cy + r * 0.7, r * 0.03, 0, TAU); ctx.fill(); } } }
    }
  }

  function heroBody(ctx, cx, cy, r, mood, noShadow, kind, outfit) {
    var has = outfit && OUTFITS.indexOf(outfit) >= 0;
    if (has && (outfit === "cape" || outfit === "astronaut")) drawOutfit(ctx, cx, cy, r, outfit, "back"); // плащ позади тела
    if (kind === "panda") pandaBody(ctx, cx, cy, r, mood, noShadow); else foxBody(ctx, cx, cy, r, mood, noShadow, has && outfit !== "scarf" && outfit !== "glasses" && outfit !== "cape" && outfit !== "astronaut", has && (outfit === "cap" || outfit === "beanie" || outfit === "pirate" || outfit === "wizard" || outfit === "santa"));
    if (has) drawOutfit(ctx, cx, cy, r, outfit, "front");
    if (kind !== 'panda' && mood !== 'happy') foxPaws(ctx, cx, cy, r);
  }

  // границы фигуры героя относительно центра тела (cx, cy), с учётом наряда: { top, bottom, left, right }; top и left отрицательны
  var OUTFIT_TOP = { scarf: 0, cap: 1.7, bow: 1.42, glasses: 0, beanie: 1.85, crown: 1.7, wizard: 2.12, star: 1.98, flowers: 1.4, headphones: 1.4, pirate: 1.5, cape: 0, santa: 1.9, astronaut: 1.85 };
  function heroBounds(size, outfit, kind) {
    var r = size * 0.4, top = 1.4, bottom = 1.42, side = 1.75; // верх: уши; низ: тень под ногами; бока: поднятые руки
    if (outfit === 'scarf') bottom = 1.42;
    if (OUTFIT_TOP[outfit]) top = Math.max(top, OUTFIT_TOP[outfit]);
    return { top: -top * r - 1, bottom: bottom * r + 1, left: -side * r - 1, right: side * r + 1 };
  }

  // герой для меню и карточек: (cx, cy) - центр тела, size - полная высота фигуры; outfit - id наряда, kind - 'fox' | 'panda'
  function drawHero(ctx, cx, cy, size, mood, outfit, kind) {
    ctx.save();
    heroBody(ctx, cx, cy, size * 0.4, mood === 'happy' ? 'happy' : 'idle', false, kind, outfit);
    ctx.restore();
  }

  function drawCharacter(ctx, cx, cy, s, t, hop, kind, outfit) {
    var r = s * 0.235;
    ctx.fillStyle = 'rgba(25,15,5,0.24)';
    ctx.beginPath(); ctx.ellipse(cx + r * 0.2, cy + r * 1.1 + hop, r * Math.max(0.5, 0.95 - hop / s), r * 0.28, 0, 0, TAU); ctx.fill();
    heroBody(ctx, cx, cy - hop, r, 'idle', true, kind, outfit);
  }

  // ---------- остров-пьедестал: низкополигональный клин под листом ----------
  // x0, w - ширина по верхней кромке, yTop - верх, ih - высота; I - тема острова
  function paintPedestal(ctx, x0, w, yTop, ih, I, seed) {
    var rnd = rng(seed), fx = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1], fy = [0, 0.34, 0.56, 0.78, 1, 0.8, 0.56, 0.32, 0];
    var Tp = [], Bp = [], i, k, kind = I.kind || 'roots', acc = I.accent || '#ffffff';
    for (i = 0; i < 9; i++) {
      if (i !== 0 && i !== 4 && i !== 8) fy[i] = clamp(fy[i] + (rnd() - 0.5) * 0.12, 0.15, 0.95);
      Tp.push([x0 + w * fx[i], yTop]);
      Bp.push([x0 + w * (0.5 + (fx[i] - 0.5) * (1 - 0.7 * fy[i])), yTop + ih * fy[i]]);
    }
    function sil() {
      ctx.beginPath(); ctx.moveTo(Tp[0][0], Tp[0][1]);
      for (i = 1; i < 9; i++) ctx.lineTo(Tp[i][0], Tp[i][1]);
      for (i = 8; i >= 0; i--) ctx.lineTo(Bp[i][0], Bp[i][1]);
      ctx.closePath();
    }
    function prof(x) { // нижний край в точке x
      for (var j = 0; j < 8; j++) if (x >= Bp[j][0] && x <= Bp[j + 1][0]) {
        var q = (x - Bp[j][0]) / Math.max(0.001, Bp[j + 1][0] - Bp[j][0]); return Bp[j][1] + (Bp[j + 1][1] - Bp[j][1]) * q;
      }
      return yTop;
    }
    function tone(j, kk, a, b2) { return shade(I.tones[(j * 2 + kk) % 7], (0.5 - (a - x0) / w) * 0.2 - ((b2 - yTop) / ih) * 0.1 + (rnd() - 0.5) * 0.08); }
    for (i = 0; i < 8; i++) {
      var a = Tp[i], b = Tp[i + 1], c = Bp[i], d = Bp[i + 1];
      poly(ctx, [a[0], a[1], b[0], b[1], c[0], c[1]], tone(i, 0, (a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3));
      poly(ctx, [b[0], b[1], c[0], c[1], d[0], d[1]], tone(i, 1, (b[0] + c[0] + d[0]) / 3, (b[1] + c[1] + d[1]) / 3));
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var lw = Math.max(1.5, ih * 0.04);
    ctx.save(); sil(); ctx.clip();
    if (kind === 'roots' || kind === 'sand' || kind === 'icicles' || kind === 'glow' || kind === 'moon' || kind === 'coral' || kind === 'lava' || kind === 'petals') {
      // кайма сверху: трава / песок / снег / мох / лунная пыль
      ctx.fillStyle = I.grass; ctx.beginPath(); ctx.moveTo(x0 - 2, yTop - 3);
      var nz = kind === 'sand' ? 0 : 1;
      for (k = 0; k <= 16; k++) ctx.lineTo(x0 + w * k / 16, yTop + 4 + (k % 2) * 4 * nz + rnd() * 5);
      ctx.lineTo(x0 + w + 2, yTop - 3); ctx.closePath(); ctx.fill();
    }
    if (kind === 'sand') {
      for (k = 0; k < 4; k++) {
        ctx.strokeStyle = k % 2 ? 'rgba(255,235,190,0.35)' : 'rgba(110,60,25,0.28)'; ctx.lineWidth = lw * (k % 2 ? 0.8 : 1.1);
        ctx.beginPath();
        for (i = 0; i <= 12; i++) {
          var sx = x0 + w * i / 12, sy = yTop + ih * (0.2 + k * 0.17) + Math.sin(i * 0.9 + k * 1.7) * ih * 0.025;
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    } else if (kind === 'glow') {
      for (k = 0; k < 4; k++) {
        var vx = x0 + w * (0.22 + k * 0.17 + (rnd() - 0.5) * 0.05), vy = yTop + ih * 0.1;
        ctx.beginPath(); ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + (rnd() - 0.5) * w * 0.14, yTop + ih * 0.45, vx + (rnd() - 0.5) * w * 0.1, prof(vx) - ih * 0.05);
        ctx.globalAlpha = 0.28; ctx.strokeStyle = acc; ctx.lineWidth = lw * 3.2; ctx.stroke();
        ctx.globalAlpha = 0.95; ctx.lineWidth = lw * 0.9; ctx.stroke(); ctx.globalAlpha = 1;
      }
      for (k = 0; k < 4; k++) {
        var gx = x0 + w * (0.25 + rnd() * 0.5), gy = yTop + ih * (0.25 + rnd() * 0.35), gr = ih * 0.1;
        var gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        gg.addColorStop(0, 'rgba(160,255,235,0.85)'); gg.addColorStop(1, 'rgba(160,255,235,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, TAU); ctx.fill();
      }
    } else if (kind === 'moon') {
      ctx.strokeStyle = acc; ctx.lineWidth = Math.max(1, lw * 0.6); ctx.globalAlpha = 0.55;
      for (i = 1; i < 8; i += 2) { ctx.beginPath(); ctx.moveTo(Tp[i][0], Tp[i][1]); ctx.lineTo(Bp[i][0], Bp[i][1]); ctx.lineTo(Tp[i + 1][0], Tp[i + 1][1]); ctx.stroke(); }
      ctx.globalAlpha = 1;
      for (k = 0; k < 3; k++) {
        var mx = x0 + w * (0.3 + k * 0.2), my = yTop + ih * (0.28 + (k % 2) * 0.16);
        ctx.fillStyle = 'rgba(15,20,35,0.35)'; ctx.beginPath(); ctx.ellipse(mx, my, w * 0.045, ih * 0.05, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(160,240,235,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(mx, my, w * 0.045, ih * 0.05, 0, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
      }
    } else if (kind === 'lava') { // раскалённые прожилки в базальтовом срезе
      ctx.strokeStyle = acc; ctx.lineCap = 'round';
      for (k = 0; k < 3; k++) {
        var lx0 = x0 + w * (0.22 + k * 0.28), ly0 = yTop + ih * 0.12;
        ctx.beginPath(); ctx.moveTo(lx0, ly0); ctx.lineTo(lx0 + w * 0.04, ly0 + ih * 0.2); ctx.lineTo(lx0 - w * 0.02, ly0 + ih * 0.38); ctx.lineTo(lx0 + w * 0.03, ly0 + ih * 0.58);
        ctx.globalAlpha = 0.3; ctx.lineWidth = lw * 3; ctx.stroke(); ctx.globalAlpha = 0.95; ctx.lineWidth = lw * 0.9; ctx.stroke(); ctx.globalAlpha = 1;
      }
    } else if (kind === 'coral') { // песчаные волны и пузырьки в срезе
      for (k = 0; k < 3; k++) {
        ctx.strokeStyle = k % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(10,50,90,0.25)'; ctx.lineWidth = lw * 0.9; ctx.beginPath();
        for (i = 0; i <= 12; i++) { var cxx = x0 + w * i / 12, cyy = yTop + ih * (0.25 + k * 0.2) + Math.sin(i * 0.8 + k) * ih * 0.03; if (i === 0) ctx.moveTo(cxx, cyy); else ctx.lineTo(cxx, cyy); }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; for (k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x0 + w * (0.2 + k * 0.2), yTop + ih * (0.3 + (k % 2) * 0.25), Math.max(1.5, ih * 0.03), 0, TAU); ctx.fill(); }
    } else if (kind === 'petals') { // лепестки, налипшие на срез
      for (k = 0; k < 7; k++) { ctx.fillStyle = k % 2 ? '#ffd3e2' : '#ff9fc0'; ctx.beginPath(); ctx.ellipse(x0 + w * (0.1 + k * 0.13), yTop + ih * (0.1 + (k % 3) * 0.14), Math.max(2, ih * 0.045), Math.max(1.2, ih * 0.025), 0.5 + k, 0, TAU); ctx.fill(); }
    } else if (kind === 'candy') { // глазурь стекает по краю, посыпка
      ctx.fillStyle = '#fff6fb'; ctx.beginPath(); ctx.moveTo(x0 - 2, yTop - 3);
      for (k = 0; k <= 8; k++) { var dxx = x0 + w * k / 8; ctx.lineTo(dxx, yTop + 3); ctx.quadraticCurveTo(dxx + w * 0.03, yTop + ih * (k % 2 ? 0.26 : 0.14), dxx + w * 0.06, yTop + 3); }
      ctx.lineTo(x0 + w + 2, yTop - 3); ctx.closePath(); ctx.fill();
      var spc = ['#ff5d8f', '#4fc3f7', '#ffd23f', '#7bd88f']; ctx.lineWidth = Math.max(1.5, lw * 0.9);
      for (k = 0; k < 9; k++) { ctx.strokeStyle = spc[k % 4]; var spx = x0 + w * (0.08 + k * 0.1), spy = yTop + ih * (0.34 + (k % 3) * 0.14); ctx.beginPath(); ctx.moveTo(spx, spy); ctx.lineTo(spx + ih * 0.06, spy + ih * 0.025 * (k % 2 ? 1 : -1)); ctx.stroke(); }
    }
    ctx.restore();
    if (kind === 'roots') { // свисающие корни
      ctx.strokeStyle = shade(I.tones[3], -0.1); ctx.lineWidth = lw * 1.1;
      for (k = 0; k < 6; k++) {
        var rx0 = x0 + w * (0.14 + k * 0.145 + (rnd() - 0.5) * 0.04), ry0 = yTop + ih * 0.12;
        var ex = rx0 + (rnd() - 0.5) * w * 0.09, ey = prof(rx0) + ih * (0.05 + rnd() * 0.12);
        ctx.beginPath(); ctx.moveTo(rx0, ry0); ctx.quadraticCurveTo(rx0 + (rnd() - 0.5) * w * 0.12, (ry0 + ey) / 2, ex, ey); ctx.stroke();
      }
    } else if (kind === 'icicles') { // сосульки
      for (i = 1; i < 8; i++) {
        var ix = Bp[i][0], iy = Bp[i][1] - 1, iw = Math.max(2.5, w * 0.022), il = ih * (i === 4 ? 0.22 : 0.08 + rnd() * 0.12);
        poly(ctx, [ix - iw, iy, ix, iy + il, ix, iy], shade(acc, 0.1));
        poly(ctx, [ix, iy, ix, iy + il, ix + iw, iy], shade(acc, -0.22));
      }
    } else if (kind === 'clouds') { // одно цельное облако под островом: общий контур и плоская тень
      var cl = [];
      for (i = 1; i < 8; i++) { var pr = Math.max(ih * (0.2 + rnd() * 0.07), w * 0.075); cl.push([Bp[i][0], Bp[i][1] - pr * 0.45, pr]); }
      var cloudPath = function (dx, dy) {
        ctx.beginPath();
        for (var q = 0; q < cl.length; q++) { ctx.moveTo(cl[q][0] + cl[q][2] + dx, cl[q][1] + dy); ctx.arc(cl[q][0] + dx, cl[q][1] + dy, cl[q][2], 0, TAU); }
        ctx.moveTo(cl[0][0] + dx, cl[0][1] - cl[0][2] * 0.7 + dy);
        for (q = 1; q < cl.length; q++) ctx.lineTo(cl[q][0] + dx, cl[q][1] - cl[q][2] * 0.7 + dy);
        for (q = cl.length - 1; q >= 0; q--) ctx.lineTo(cl[q][0] + dx, cl[q][1] + cl[q][2] * 0.7 + dy);
        ctx.closePath();
      };
      ctx.lineJoin = 'round';
      cloudPath(0, 0); ctx.fillStyle = '#d6b2cc'; ctx.strokeStyle = '#d6b2cc'; ctx.lineWidth = 4; ctx.fill(); ctx.stroke();
      cloudPath(0, 0); ctx.fillStyle = shade(acc, -0.1); ctx.fill();
      ctx.save(); cloudPath(0, 0); ctx.clip(); cloudPath(-2, -5); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    } else if (kind === 'sand') { // падающие камешки
      for (k = 0; k < 3; k++) {
        var qx = x0 + w * (0.38 + k * 0.12), qy = yTop + ih * (1.0 + k * 0.05 + rnd() * 0.05), qs = Math.max(3, ih * (0.05 + rnd() * 0.04));
        poly(ctx, [qx - qs, qy, qx - qs * 0.5, qy - qs, qx + qs, qy - qs * 0.4, qx + qs * 0.6, qy + qs * 0.5], I.tones[k]);
        poly(ctx, [qx + qs, qy - qs * 0.4, qx + qs * 0.6, qy + qs * 0.5, qx, qy + qs * 0.1], shade(I.tones[3], -0.1));
      }
    } else if (kind === 'moon') { // парящие камни
      for (k = 0; k < 2; k++) {
        var mx2 = x0 + w * (k ? 0.72 : 0.28), my2 = yTop + ih * (k ? 0.98 : 0.9), ms = Math.max(3, ih * 0.07);
        poly(ctx, [mx2 - ms, my2, mx2 - ms * 0.4, my2 - ms, mx2 + ms, my2 - ms * 0.5, mx2 + ms * 0.7, my2 + ms * 0.6], shade(I.tones[0], 0.1));
        poly(ctx, [mx2 + ms, my2 - ms * 0.5, mx2 + ms * 0.7, my2 + ms * 0.6, mx2, my2 + ms * 0.2], shade(I.tones[3], -0.1));
      }
    } else if (kind === 'glow') { // светящиеся грибы под днищем
      for (k = 0; k < 3; k++) {
        var gx2 = Bp[2 + k * 2][0], gy2 = Bp[2 + k * 2][1] - 1, gs = Math.max(3, ih * 0.08);
        var gl = ctx.createRadialGradient(gx2, gy2 + gs, 0, gx2, gy2 + gs, gs * 2.6);
        gl.addColorStop(0, 'rgba(120,255,230,0.5)'); gl.addColorStop(1, 'rgba(120,255,230,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(gx2, gy2 + gs, gs * 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = acc; ctx.fillRect(gx2 - gs * 0.2, gy2, gs * 0.4, gs * 0.8);
        ctx.beginPath(); ctx.ellipse(gx2, gy2 + gs * 0.9, gs * 0.7, gs * 0.5, 0, 0, Math.PI); ctx.fill();
      }
    }
  }

  // сцена острова для меню и карточек: плавающий остров мира с дорожкой и декором, вписана в w x h, фон прозрачный
  function islandGeom(w, h) {
    var rx = w * 0.455, ry = Math.min(h * 0.17, rx * 0.4), e = clamp(h * 0.04, 3, 16);
    return { cx: w / 2, cy: h * 0.41, rx: rx, ry: ry, e: e, ih: h * 0.38 };
  }
  // точка, где удобно стоять герою (у начала дорожки): {x, y, size}
  function islandHeroSpot(w, h) {
    var g = islandGeom(w, h);
    return { x: g.cx - g.rx * 0.46, y: g.cy + g.ry * 0.3, size: Math.min(h * 0.34, w * 0.2) };
  }

  // кривая дороги острова: единая формула для рисования и для героя. Контрольные точки в долях полуосей острова.
  function roadPts(w, h) {
    var g = islandGeom(w, h);
    function Pt(u, v) { return [g.cx + u * g.rx * 0.9, g.cy + v * g.ry * 0.9]; }
    return { pts: [Pt(-1.05, 0.5), Pt(-0.6, 0.85), Pt(-0.15, 0.75), Pt(0.0, 0.3), Pt(0.15, -0.1), Pt(0.1, -0.35), Pt(0.55, -0.2), Pt(1.05, -0.05)],
      rw: clamp(Math.min(g.ry * 0.5, h * 0.075), 4, 40) };
  }
  function cubic(a, b, c, d, u) {
    var m = 1 - u, k0 = m * m * m, k1 = 3 * m * m * u, k2 = 3 * m * u * u, k3 = u * u * u;
    return [k0 * a[0] + k1 * b[0] + k2 * c[0] + k3 * d[0], k0 * a[1] + k1 * b[1] + k2 * c[1] + k3 * d[1]];
  }
  // точка на середине дороги, t: 0 - левый край листа, 1 - линия сгиба (на приподнятую часть дорога идёт дальше, но герой туда не заходит)
  function islandRoadPoint(w, h, t) {
    var r = roadPts(w, h), p = r.pts, u = clamp(t, 0, 1) * 2, a, q;
    if (u <= 1) q = cubic(p[0], p[1], p[2], p[3], u); else q = cubic(p[3], p[4], p[5], p[6], u - 1);
    return { x: q[0], y: q[1], w: r.rw };
  }

  function drawIsland2D(ctx, world, w, h) {
    var prevTH = TH, prevSeed = LEVEL_SEED;
    TH = FW.Themes.get(world); LEVEL_SEED = world * 13 + 5;
    var I = TH.island, rnd = rng(world * 977 + 31), g = islandGeom(w, h), cx = g.cx, cy = g.cy, rx = g.rx, ry = g.ry, e = g.e, i, k;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // пьедестал
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cx + rx * 0.62, h); ctx.clip(); // справа от приподнятого края пьедестала нет
    paintPedestal(ctx, cx - rx * 0.98, rx * 1.96, cy + e * 0.4, g.ih, I, world * 31 + 7);
    ctx.restore();
    // многоугольник поверхности (8 вершин, чуть неровный)
    var ang = [], jit = [];
    for (i = 0; i < 8; i++) { ang.push(i * TAU / 8); jit.push(1 + (rnd() - 0.5) * 0.05); }
    function ring(sc, dy) {
      var q = [];
      for (var j = 0; j < 8; j++) q.push(cx + Math.cos(ang[j]) * rx * sc * jit[j], cy + dy + Math.sin(ang[j]) * ry * sc * jit[j]);
      return q;
    }
    function ringPath(q) { ctx.beginPath(); ctx.moveTo(q[0], q[1]); for (var j = 2; j < q.length; j += 2) ctx.lineTo(q[j], q[j + 1]); ctx.closePath(); }
    function drawSurface() {
      rnd = rng(world * 977 + 99);
    // торец листа: три слоя бумаги
    var rimCols = [shade(TH.paperThick, -0.16), TH.paperThick, shade(TH.paperThick, 0.14)];
    for (k = 0; k < 3; k++) { ring(1, e * (1 - k / 3)); ctx.fillStyle = rimCols[k]; ringPath(ring(1, e * (1 - k / 3))); ctx.fill(); }
    // лист и земля
    ringPath(ring(1, 0)); ctx.fillStyle = TH.paper; ctx.fill();
    var outer = ring(1, 0), inner = ring(0.9, 0), base = TH.ground[0];
    for (k = 0; k < 8; k++) {
      var k2 = (k + 1) % 8, mx = (inner[k * 2] + inner[k2 * 2]) / 2;
      var lt = (0.5 - (mx - (cx - rx)) / (2 * rx)) * 0.1 + (rnd() - 0.5) * 0.05;
      poly(ctx, [cx, cy, inner[k * 2], inner[k * 2 + 1], inner[k2 * 2], inner[k2 * 2 + 1]], shade(base, lt));
    }
    ctx.strokeStyle = TH.paperEdge; ctx.lineWidth = 1.5; ringPath(outer); ctx.stroke();
    // дорожка
    ctx.save(); ringPath(inner); ctx.clip();
    function Pt(u, v) { return [cx + u * rx * 0.9, cy + v * ry * 0.9]; }
    var RP = roadPts(w, h), p0 = RP.pts[0], p1 = RP.pts[1], p2 = RP.pts[2], p3 = RP.pts[3], p4 = RP.pts[4], p5 = RP.pts[5], p6 = RP.pts[6], p7 = RP.pts[7], rw = RP.rw;
    [[TH.road[0], rw + 4], [TH.road[1], rw]].forEach(function (pass) {
      ctx.strokeStyle = pass[0]; ctx.lineWidth = pass[1]; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); ctx.bezierCurveTo(p4[0], p4[1], p5[0], p5[1], p6[0], p6[1]); ctx.lineTo(p7[0], p7[1]); ctx.stroke();
    });
    ctx.restore();
    // декор: сзади вперёд, дальние мельче
    var spots = [[-0.58, -0.3, 0], [-0.12, -0.48, 1], [0.12, -0.72, 2], [0.74, -0.8, 1], [0.62, -0.9, 0], [0.3, 0.82, 2], [-0.84, 0.0, 1]];
    spots.sort(function (a, b) { return a[1] - b[1]; });
    var sBase = Math.min(h * 0.42, w * 0.3);
    for (i = 0; i < spots.length; i++) {
      var sp = spots[i], pt = Pt(sp[0], sp[1]), ss = sBase * (0.82 + 0.28 * (sp[1] + 1) / 2);
      var dd = TH.decor[0], tot = 0, j;
      for (j = 0; j < TH.decor.length; j++) tot += TH.decor[j].w;
      var pv = Math.floor(rnd() * tot);
      for (j = 0; j < TH.decor.length; j++) { if (pv < TH.decor[j].w) { dd = TH.decor[j]; break; } pv -= TH.decor[j].w; }
      if (world === 4) { dd = TH.decor[[0, 1, 0, 2, 0, 1, 0][i]]; if (dd.k === 'puff') ss *= 1.5; }
      if (world === 6) { dd = [{ k: 'tuft', c: ['#6f9a48'] }, { k: 'tower', c: ['#b7aa92', '#8f8269', '#b5503c'] }, { k: 'banner', c: ['#5a4030', '#c8453a', '#ffd23f'] }, { k: 'tower', c: ['#b7aa92', '#8f8269', '#b5503c'] }, { k: 'tuft', c: ['#6f9a48'] }, { k: 'ruin', c: ['#ded2b8', '#a89a7e'] }, { k: 'tuft', c: ['#6f9a48'] }][i]; if (dd.k === 'tower') ss *= 0.8; }
      var low = sp[1] > 0.7, isHouse = world === 0 && sp[0] === 0.74; // перед дорогой - только низкий декор
      if (low) { var lows = TH.decor.filter(function (q) { return q.k === "tuft" || q.k === "flowers" || q.k === "pebbles" || q.k === "crater" || q.k === "sunspark" || q.k === "crack"; }); dd = lows.length ? lows[0] : { k: "pebbles", c: TH.decor[0].c }; }
      if (world === 5 && sp[0] === -0.58) pt = Pt(-0.92, -0.25); // кристаллы не растут из головы героя
      if (world === 5 && sp[0] === -0.12) pt = Pt(-0.72, -0.72);
      if (world === 6 && sp[0] === -0.12) pt = Pt(-1.02, -0.38); // башня влево к руинам, не растёт из головы героя
      if (dd.k === 'sunspark') ss *= 0.5;
      if (pt[0] > xf - 1 && ss * (isHouse ? 2.0 : 1.7) > pt[1] - 2) ss = Math.max(4, (pt[1] - 2) / (isHouse ? 2.0 : 1.7)); // правый декор не вылезает за верх сцены
      var hw = ss * (isHouse ? 0.62 : (dd.k === "puff" ? 0.62 : 0.5)); // фигура целиком по одну сторону линии сгиба
      if (pt[0] - hw < xf && pt[0] + hw > xf) pt[0] = pt[0] >= xf ? xf + hw + 2 : xf - hw - 2;
      if (pt[0] > xf && pt[0] + hw > cx + rx * 0.97) { var scl = Math.max(isHouse ? 0.85 : 0.7, (cx + rx * 0.97 - xf - 2) / (2 * hw)); ss *= scl; hw *= scl; pt[0] = Math.max(xf + hw + 2, Math.min(pt[0], cx + rx * 0.97 - hw)); }
      if (isHouse) { // в зелёном мире - домик
        DECOR.house(ctx, pt[0], pt[1], ss * 2.1, TH.decor[3].c);
      } else if (dd.k === "house") {
        DECOR.tree(ctx, pt[0], pt[1], ss, TH.decor[0].c);
      } else if (dd.k === 'tuft' || dd.k === 'flowers' || dd.k === 'pebbles') {
        DECOR[dd.k](ctx, pt[0], pt[1], ss * 1.2, dd.c);
      } else DECOR[dd.k](ctx, pt[0], pt[1], ss, dd.c);
    }
    }
    // линия сгиба и приподнятый край: правая часть листа поднята примерно на 27 градусов (статично), под ней виден кремовый оборот
    var th27 = 40 * Math.PI / 180, cs27 = Math.cos(th27), sn27 = Math.sin(th27) * 0.3, xf = cx + rx * 0.5;
    var yTopF = cy - ry - 2, yBotF = cy + ry + e + 2;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, xf, h); ctx.clip(); drawSurface(); ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(xf, 0, w, h); ctx.clip();
    ctx.transform(cs27, -sn27, 0, 1, xf * (1 - cs27), sn27 * xf);
    ringPath(ring(1, 0)); ctx.save(); ctx.translate(0, 6); ctx.fillStyle = '#F6E9CC'; ctx.fill(); ctx.restore(); // кремовый оборот листа
    ringPath(ring(1, 0)); ctx.rect(cx - rx * 2, 0, rx * 4 + w, cy); ctx.clip(); drawSurface(); // выше листа клип открыт: высокий декор не обрезается краем
    ctx.restore();
    if (I.light) { // тёплый закатный свет слева-сверху
      ctx.save(); ringPath(ring(0.98, 0)); ctx.clip();
      var wl = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx * 0.6, cy + ry);
      wl.addColorStop(0, I.light); wl.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = wl; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2); ctx.restore();
    }
    ctx.save(); ringPath(ring(0.9, 0)); ctx.clip();
    ctx.setLineDash([6, 4]); ctx.strokeStyle = TH.foldLine.cut; ctx.globalAlpha = 0.7; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xf, yTopF); ctx.lineTo(xf, yBotF); ctx.stroke();
    ctx.restore();
    ctx.restore();
    TH = prevTH; LEVEL_SEED = prevSeed;
  }

  function findCell(board, type) {
    for (var i = 0; i < board.cells.length; i++) {
      if (board.cells[i].type === type) return { x: i % board.w, y: Math.floor(i / board.w) };
    }
    return null;
  }

  function charPosition(view, second) {
    var route = second ? view.route2 : view.route, walk = second ? view.walk2 : view.walk;
    if (walk && route && route.length > 1) {
      var seg = FW.Pathfinding.locate(route, walk.p), i = seg.i, fr = seg.fr;
      var a = cellCenter(view, route[i].x, route[i].y), b = cellCenter(view, route[i + 1].x, route[i + 1].y);
      if (seg.jump) { // портал: сжимается в первом, вырастает во втором
        var half = fr < 0.5, q = half ? 1 - fr * 2 : (fr - 0.5) * 2, e2 = q * q * (3 - 2 * q);
        var at = half ? a : b;
        return { x: at.x, y: at.y + view.cs * 0.06, hop: 0, scale: e2 };
      }
      var hop = Math.abs(Math.sin(fr * Math.PI)) * view.cs * 0.14;
      return { x: a.x + (b.x - a.x) * fr, y: a.y + (b.y - a.y) * fr + view.cs * 0.06, hop: hop, scale: 1 };
    }
    var cell = walk && route && route.length ? route[route.length - 1] : findCell(view.state.board, second ? TY_START2 : T.START);
    if (!cell) return null;
    var c = cellCenter(view, cell.x, cell.y);
    return { x: c.x, y: c.y + view.cs * 0.06, hop: 0, scale: 1 };
  }

  // ---------- сгиб ----------
  // положение большей доски (fromPos) и меньшей (toPos) на экране
  function foldGeometry(view, anim) {
    var mv = anim.move, cs = view.cs;
    var movingFirst = mv.side === 'left' || mv.side === 'top';
    var d = movingFirst ? mv.at * cs : 0;
    var vx = mv.axis === 'V' ? d : 0, vy = mv.axis === 'H' ? d : 0;
    var fromPos, toPos;
    if (!anim.reverse) {
      fromPos = centerPos(view, anim.fromBoard);
      toPos = { x: fromPos.x + vx, y: fromPos.y + vy };
    } else {
      toPos = centerPos(view, anim.toBoard);
      fromPos = { x: toPos.x - vx, y: toPos.y - vy };
    }
    return { fromPos: fromPos, toPos: toPos };
  }

  // клетки откидываемой половины доски
  function movCells(board, mv) {
    var k = mv.at, W = board.w, H = board.h, first = mv.side === 'left' || mv.side === 'top';
    if (mv.axis === 'V') return first ? { c0: 0, c1: k, r0: 0, r1: H } : { c0: k, c1: W, r0: 0, r1: H };
    return first ? { c0: 0, c1: W, r0: 0, r1: k } : { c0: 0, c1: W, r0: k, r1: H };
  }

  // откидываемая половина рисуется один раз в offscreen-canvas и потом натягивается тонкими полосами
  var FOLDC = { anim: null, img: null, w: 0, h: 0 };
  function movImage(view, a, g, mov, rc) {
    var dpr = view.dpr || 1;
    if (FOLDC.anim === a && FOLDC.img && FOLDC.dpr === dpr) return FOLDC.img;
    var cv = FOLDC.img || document.createElement("canvas");
    cv.width = Math.ceil(rc.w * dpr); cv.height = Math.ceil(rc.h * dpr);
    var c2 = cv.getContext('2d');
    c2.setTransform(dpr, 0, 0, dpr, -rc.x * dpr, -rc.y * dpr);
    var prevBottom = BOTTOM; BOTTOM = 99999;
    drawSheet(c2, rc, false, view.cs, false, false);
    drawTiles(c2, a.fromBoard, g.fromPos, view.cs, mov, 0);
    BOTTOM = prevBottom;
    FOLDC.anim = a; FOLDC.img = cv; FOLDC.dpr = dpr;
    return cv;
  }

  function drawFoldAnim(ctx, view) {
    var a = view.foldAnim, g = foldGeometry(view, a), fb = a.fromBoard, tb = a.toBoard, mv = a.move;
    var cs = view.cs, t = 0, k = mv.at, isV = mv.axis === 'V';
    var movingFirst = mv.side === 'left' || mv.side === 'top';
    var W = fb.w, H = fb.h, mov, fix, mgMov, mgFix, i;
    mov = movCells(fb, mv);
    if (isV) {
      fix = movingFirst ? { c0: k, c1: W, r0: 0, r1: H } : { c0: 0, c1: k, r0: 0, r1: H };
      mgMov = movingFirst ? { l: 1, r: 0, t: 1, b: 1 } : { l: 0, r: 1, t: 1, b: 1 };
      mgFix = movingFirst ? { l: 0, r: 1, t: 1, b: 1 } : { l: 1, r: 0, t: 1, b: 1 };
    } else {
      fix = movingFirst ? { c0: 0, c1: W, r0: k, r1: H } : { c0: 0, c1: W, r0: 0, r1: k };
      mgMov = movingFirst ? { l: 1, r: 1, t: 1, b: 0 } : { l: 1, r: 1, t: 0, b: 1 };
      mgFix = movingFirst ? { l: 1, r: 1, t: 0, b: 1 } : { l: 1, r: 1, t: 1, b: 0 };
    }
    var p = clamp(a.p, 0, 1), e = ease(p);
    var fade = clamp((p - 0.8) / 0.2, 0, 1);

    drawRegion(ctx, fb, g.fromPos, cs, fix, mgFix, t, true);
    if (fade > 0) {
      ctx.save(); ctx.globalAlpha = fade;
      drawRegion(ctx, tb, g.toPos, cs, fullReg(tb), ALL_MG, t, false, true);
      ctx.restore();
    }

    // тень на неподвижной половине (ширина следует за |cos(theta)|)
    var lineX = g.fromPos.x + (isV ? k * cs : 0), lineY = g.fromPos.y + (isV ? 0 : k * cs);
    var shadowA = 0.32 * Math.sin(Math.PI * e) * (1 - fade);
    if (shadowA > 0.005) {
      var fr = regionRect(g.fromPos, cs, fix, mgFix), grad;
      var movLen = (isV ? (mov.c1 - mov.c0) : (mov.r1 - mov.r0)) * cs;
      var gw = cs * 0.3 + Math.abs(Math.cos(Math.PI * e)) * movLen * 0.6;
      ctx.save();
      ctx.beginPath(); ctx.rect(fr.x, fr.y, fr.w, fr.h); ctx.clip();
      if (isV) {
        var dirx = movingFirst ? 1 : -1;
        grad = ctx.createLinearGradient(lineX, 0, lineX + dirx * gw, 0);
        grad.addColorStop(0, 'rgba(0,0,0,' + shadowA + ')'); grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(Math.min(lineX, lineX + dirx * gw), fr.y, gw, fr.h);
      } else {
        var diry = movingFirst ? 1 : -1;
        grad = ctx.createLinearGradient(0, lineY, 0, lineY + diry * gw);
        grad.addColorStop(0, 'rgba(0,0,0,' + shadowA + ')'); grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(fr.x, Math.min(lineY, lineY + diry * gw), fr.w, gw);
      }
      ctx.restore();
    }

    // персонаж: на неподвижной половине стоит всегда; на движущейся едет на листе и появляется на новой клетке в конце
    var heroes = [{ ty: T.START, kind: 'fox', outfit: view.outfit }, { ty: TY_START2, kind: 'panda', outfit: null }], hi;
    for (hi = 0; hi < 2; hi++) {
      var hh0 = heroes[hi];
      hh0.sc = findCell(fb, hh0.ty); hh0.tc = findCell(tb, hh0.ty); hh0.onMoving = false;
      if (hh0.sc) {
        hh0.onMoving = isV ? (movingFirst ? hh0.sc.x < k : hh0.sc.x >= k) : (movingFirst ? hh0.sc.y < k : hh0.sc.y >= k);
        var alpha = hh0.onMoving ? fade : 1;
        if (hh0.tc && alpha > 0.01) {
          ctx.save(); ctx.globalAlpha = alpha;
          drawCharacter(ctx, g.toPos.x + (hh0.tc.x + 0.5) * cs, g.toPos.y + (hh0.tc.y + 0.5) * cs + cs * 0.06, cs, t, 0, hh0.kind, hh0.outfit);
          ctx.restore();
        }
      }
    }

    // откидываемая половина. theta 0..90: лицевая сторона, 90..180: обратная (кремовая бумага).
    // Дальний от шарнира край поднимается к зрителю: масштаб поперёк 1 + 0.12 sin(theta).
    var theta = Math.PI * e, sx = Math.cos(theta), lift = 0.12 * Math.sin(theta);
    var rc = regionRect(g.fromPos, cs, mov, mgMov);
    var hinge = isV ? lineX : lineY;
    var lo = isV ? rc.x : rc.y, hi = lo + (isV ? rc.w : rc.h);
    var far = Math.abs(lo - hinge) > Math.abs(hi - hinge) ? lo : hi;
    var span = Math.max(1, Math.abs(far - hinge));
    var cross0 = isV ? rc.y : rc.x, cross1 = cross0 + (isV ? rc.h : rc.w);
    var crossC = (cross0 + cross1) / 2;
    function mapPt(u, v) {
      var f = Math.abs(u - hinge) / span, hs = 1 + lift * f;
      var uu = hinge + (u - hinge) * sx, vv = crossC + (v - crossC) * hs;
      return isV ? [uu, vv] : [vv, uu];
    }
    var q0 = mapPt(hinge, cross0), q1 = mapPt(far, cross0), q2 = mapPt(far, cross1), q3 = mapPt(hinge, cross1);
    function outline() { ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]); ctx.closePath(); }
    ctx.save();
    ctx.globalAlpha = 1 - fade;
    // мягкая тень листа на земле
    ctx.save();
    ctx.shadowColor = 'rgba(30,20,5,0.34)'; ctx.shadowBlur = 16 * (0.4 + lift * 6); ctx.shadowOffsetX = 5; ctx.shadowOffsetY = 9;
    outline(); ctx.fillStyle = sx > 0.02 ? TH.paper : '#efe3bd'; ctx.fill();
    ctx.restore();
    if (sx > 0.02) {
      // половина берётся из готовой картинки и натягивается тонкими полосами с перекрытием; контур - один гладкий многоугольник
      var img = movImage(view, a, g, mov, rc), dpr = view.dpr || 1;
      var L = isV ? rc.w : rc.h, Cc = isV ? rc.h : rc.w, sign = far > hinge ? 1 : -1, hingeHigh = hinge >= (lo + hi) / 2;
      var N = clamp(Math.ceil(L * sx / 2), 6, 64);
      ctx.save(); outline(); ctx.clip();
      for (i = 0; i < N; i++) {
        var d0 = L * i / N, d1 = L * (i + 1) / N;
        var a0 = hingeHigh ? L - d1 : d0, a1 = hingeHigh ? L - d0 : d1;
        var u0 = hinge + sign * d0 * sx, u1 = hinge + sign * d1 * sx, ulo = Math.min(u0, u1) - 0.6, uw = Math.abs(u1 - u0) + 1.2;
        var ch = Cc * (1 + lift * (d1 / L)) + 1;
        if (isV) ctx.drawImage(img, a0 * dpr, 0, (a1 - a0) * dpr, img.height, ulo, crossC - ch / 2, uw, ch);
        else ctx.drawImage(img, 0, a0 * dpr, img.width, (a1 - a0) * dpr, crossC - ch / 2, ulo, ch, uw);
      }
      ctx.fillStyle = 'rgba(40,25,5,' + (0.26 * (1 - sx) / 2) + ')';
      outline(); ctx.fill();
      ctx.restore();
      // персонаж едет на листе
      for (hi = 0; hi < 2; hi++) {
        var hq = heroes[hi], sc = hq.sc;
        if (!sc || !hq.onMoving) continue;
        var cu = isV ? g.fromPos.x + (sc.x + 0.5) * cs : g.fromPos.y + (sc.y + 0.5) * cs;
        var cv = isV ? g.fromPos.y + (sc.y + 0.5) * cs : g.fromPos.x + (sc.x + 0.5) * cs;
        var cp = mapPt(cu, cv);
        ctx.save();
        ctx.translate(cp[0], cp[1]);
        if (isV) ctx.scale(sx, 1); else ctx.scale(1, sx);
        drawCharacter(ctx, 0, cs * 0.06, cs, t, 0, hq.kind, hq.outfit);
        ctx.restore();
      }
    } else {
      // обратная сторона: кремовая бумага с лёгкой фактурой волокон, один цельный многоугольник
      var back = Math.min(1, -sx + 0.05);
      var hm = mapPt(hinge, crossC), fm = mapPt(far, crossC);
      var bg = ctx.createLinearGradient(hm[0], hm[1], fm[0], fm[1]); // от тёмного у сгиба к светлому у края
      bg.addColorStop(0, '#d6c595'); bg.addColorStop(1, '#f8eecd');
      outline(); ctx.fillStyle = bg; ctx.fill();
      // слабый зеркальный просвет рисунка (10 %) внутри кремовой рамки ~8 px
      var ins = 8, sg2 = far > hinge ? 1 : -1;
      var i0 = mapPt(hinge, cross0 + ins), i1 = mapPt(far - sg2 * ins, cross0 + ins), i2 = mapPt(far - sg2 * ins, cross1 - ins), i3 = mapPt(hinge, cross1 - ins);
      var img2 = movImage(view, a, g, mov, rc), dpr2 = view.dpr || 1;
      var L2 = isV ? rc.w : rc.h, Cc2 = isV ? rc.h : rc.w, hingeHigh2 = hinge >= (lo + hi) / 2, N2 = 24;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(i0[0], i0[1]); ctx.lineTo(i1[0], i1[1]); ctx.lineTo(i2[0], i2[1]); ctx.lineTo(i3[0], i3[1]); ctx.closePath(); ctx.clip();
      var mainCtx = ctx, tcv = document.createElement('canvas'); // просвет: сначала целиком с непрозрачностью 1 во временный холст, затем один раз 0.1
      tcv.width = mainCtx.canvas.width; tcv.height = mainCtx.canvas.height;
      ctx = tcv.getContext('2d'); ctx.setTransform(mainCtx.getTransform());
      for (i = 0; i < N2; i++) {
        var e0 = L2 * i / N2, e1 = L2 * (i + 1) / N2;
        var c0 = hingeHigh2 ? L2 - e1 : e0, c1 = hingeHigh2 ? L2 - e0 : e1;
        var w0 = hinge + sg2 * e0 * sx, w1 = hinge + sg2 * e1 * sx, wlo = Math.min(w0, w1) - 0.2, ww = Math.abs(w1 - w0) + 0.4;
        var chh = Cc2 * (1 + lift * (e1 / L2)) + 1;
        var wc = (w0 + w1) / 2; ctx.save(); // каждая полоса зеркальна: оборот листа
        if (isV) { ctx.translate(wc, 0); ctx.scale(-1, 1); ctx.drawImage(img2, c0 * dpr2, 0, (c1 - c0) * dpr2, img2.height, -ww / 2, crossC - chh / 2, ww, chh); }
        else { ctx.translate(0, wc); ctx.scale(1, -1); ctx.drawImage(img2, 0, c0 * dpr2, img2.width, (c1 - c0) * dpr2, crossC - chh / 2, -ww / 2, chh, ww); }
        ctx.restore();
      }
      ctx = mainCtx; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha *= 0.1; ctx.drawImage(tcv, 0, 0); ctx.restore();
      ctx.restore();
      ctx.save(); outline(); ctx.clip();
      ctx.fillStyle = 'rgba(60,40,10,' + (0.06 * back) + ')';
      outline(); ctx.fill();
      ctx.restore();
    }
    // светлая кромка свободного края листа + тонкая тень (толщина бумаги)
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(90,65,25,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1] + 1); ctx.lineTo(q2[0], q2[1] + 1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.stroke();
    ctx.restore();
  }

  // свечение вокруг дороги клетки (контур новой соединённой дороги в предпросмотре)
  function glowRoad(ctx, mask, x, y, s) {
    var cx = x + s / 2, cy = y + s / 2, dirs = [[B.UP, 0, -1], [B.RIGHT, 1, 0], [B.DOWN, 0, 1], [B.LEFT, -1, 0]];
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip(); ctx.lineCap = 'butt'; // свечение не вылезает за клетку
    [[s * 0.72, 'rgba(255,236,110,0.28)'], [s * 0.6, 'rgba(255,240,130,0.85)']].forEach(function (pass) {
      ctx.strokeStyle = pass[1]; ctx.fillStyle = pass[1]; ctx.lineWidth = pass[0];
      ctx.beginPath();
      for (var i = 0; i < 4; i++) if (mask & dirs[i][0]) { ctx.moveTo(cx, cy); ctx.lineTo(cx + dirs[i][1] * s / 2, cy + dirs[i][2] * s / 2); }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, pass[0] / 2, 0, TAU); ctx.fill();
    });
    ctx.restore();
  }

  // предпросмотр хода: принимающая сторона в полном цвете; на ней призрак результата (только значимое: дороги, мост, вода,
  // препятствия, портал, цель, вместо старта - герой) 63 % с белым контуром 2 px, пунктирная граница приземления #FFAE22,
  // новая соединённая дорога в сплошном свете. Уезжающая половина приподнята (тень и светлая кромка)
  var GHOST = { a: null, b: null };
  function ghostCv(which, w, h) {
    var c = GHOST[which] || (GHOST[which] = document.createElement('canvas'));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return c;
  }
  function drawGhostTiles(c2, tb, tp, cs, bd, offC, offR, outfit) {
    var i, j;
    for (j = 0; j < tb.h; j++) {
      for (i = 0; i < tb.w; i++) {
        var cl = B.cell(tb, i, j), x = tp.x + i * cs, y = tp.y + j * cs, ty = cl.type;
        var oc0 = B.cell(bd, i + offC, j + offR); if (oc0 && oc0.type === cl.type && oc0.conn === cl.conn) continue; // неизменные клетки остаются в полном цвете
        if (ty === T.PATH) { drawRoad(c2, cl.conn, x, y, cs, false); drawCurb(c2, cl, x, y, cs, tb, i, j); }
        else if (ty === T.WATER) drawWater(c2, x, y, cs, 0);
        else if (ty === T.BRIDGE) { drawWater(c2, x, y, cs, 0); drawBridge(c2, cl.conn, x, y, cs); }
        else if (ty === T.OBSTACLE) { OBS_V = ((i * 7 + j * 13) % 3 + 3) % 3; drawObstacle(c2, x, y, cs); }
        else if (ty === T.PORTAL) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawPortal(c2, x, y, cs); }
        else if (ty === T.GOAL) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawGoal(c2, x, y, cs); }
        else if (ty === T.START) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawCharacter(c2, x + cs / 2, y + cs / 2 + cs * 0.06, cs, 0, 0, "fox", outfit); }
        else if (ty === TY_START2) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawCharacter(c2, x + cs / 2, y + cs / 2 + cs * 0.06, cs, 0, 0, 'panda'); }
        else if (ty === TY_GOAL2) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawGoal2(c2, x, y, cs); }
        else if (ty === TY_KEY) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawKey(c2, x, y, cs); }
        else if (ty === TY_DOOR) { drawRoad(c2, connectedMask(tb, i, j), x, y, cs, true); drawDoor(c2, x, y, cs, false); }
      }
    }
  }

  function drawPreview(ctx, view, mv) {
    var st = view.state, bd = st.board, cs = view.cs, pos = view.pos, rg = moveRegion(view, mv), first = mv.side === 'left' || mv.side === 'top';
    var ns = FW.Folding.fold(st, mv), i, j, dpr = view.dpr || 1;
    if (ns) {
      var tb = ns.board, offC = (mv.axis === 'V' && first) ? mv.at : 0, offR = (mv.axis === 'H' && first) ? mv.at : 0;
      var tp = { x: pos.x + offC * cs, y: pos.y + offR * cs };
      // новая соединённая дорога: клетки результата, отличающиеся от принимающей половины (сплошной свет)
      for (j = 0; j < tb.h; j++) {
        for (i = 0; i < tb.w; i++) {
          var nc = B.cell(tb, i, j), oc = B.cell(bd, i + offC, j + offR);
          if (!nc || !oc || !nc.conn || (nc.type !== T.PATH && nc.type !== T.BRIDGE)) continue;
          if (oc.type === nc.type && oc.conn === nc.conn) continue;
          glowRoad(ctx, nc.conn, tp.x + i * cs, tp.y + j * cs, cs);
        }
      }
      // призрак: рисуем в слой, белый контур - смещённые белые силуэты
      var W = Math.ceil(view.cssW * dpr), H = Math.ceil(view.cssH * dpr);
      var la = ghostCv('a', W, H), lb = ghostCv('b', W, H), a2 = la.getContext('2d'), b2 = lb.getContext('2d');
      a2.setTransform(1, 0, 0, 1, 0, 0); a2.clearRect(0, 0, W, H); a2.setTransform(dpr, 0, 0, dpr, 0, 0);
      var pn = NOPIN; NOPIN = true;
      drawGhostTiles(a2, tb, tp, cs, bd, offC, offR, view.outfit);
      NOPIN = pn;
      b2.setTransform(1, 0, 0, 1, 0, 0); b2.globalCompositeOperation = 'source-over'; b2.clearRect(0, 0, W, H);
      b2.drawImage(la, 0, 0); b2.globalCompositeOperation = 'source-in'; b2.fillStyle = '#ffffff'; b2.fillRect(0, 0, W, H);
      b2.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.beginPath(); ctx.rect(pos.x - 4, pos.y - 4, bd.w * cs + 8, bd.h * cs + 8); ctx.clip();
      var o = [[2, 0], [-2, 0], [0, 2], [0, -2], [1.4, 1.4], [-1.4, 1.4], [1.4, -1.4], [-1.4, -1.4]];
      ctx.globalAlpha = 0.9;
      for (i = 0; i < o.length; i++) ctx.drawImage(lb, 0, 0, W, H, o[i][0], o[i][1], view.cssW, view.cssH);
      ctx.globalAlpha = 0.97;
      ctx.drawImage(la, 0, 0, W, H, 0, 0, view.cssW, view.cssH);
      ctx.restore();
      // потерянные дороги: клетка была проходимой (в любой из двух накладываемых), а стала непроходимой - бледный контур и красный крестик
      var kk = mv.at;
      for (j = 0; j < tb.h; j++) for (i = 0; i < tb.w; i++) {
        var nc2 = B.cell(tb, i, j), colx = i + offC, rowy = j + offR;
        if (!nc2 || B.isWalkable(nc2)) continue;
        var sa = B.cell(bd, colx, rowy), sb = B.cell(bd, mv.axis === 'V' ? 2 * kk - 1 - colx : colx, mv.axis === 'H' ? 2 * kk - 1 - rowy : rowy);
        var src = sa && B.isWalkable(sa) ? sa : (sb && B.isWalkable(sb) ? sb : null);
        if (!src) continue;
        var lx = tp.x + i * cs, ly = tp.y + j * cs, lcx = lx + cs / 2, lcy = ly + cs / 2, lcn = src === sb ? (mv.axis === 'V' ? B.mirrorV(src.conn) : B.mirrorH(src.conn)) : src.conn;
        ctx.save(); ctx.beginPath(); ctx.rect(lx, ly, cs, cs); ctx.clip();
        ctx.globalAlpha = 0.42;
        if (src.type === T.PATH || src.type === T.BRIDGE) drawRoad(ctx, lcn, lx, ly, cs, false);
        else { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(lcx, lcy, cs * 0.28, 0, TAU); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.lineCap = 'round';
        var cr2 = cs * 0.12;
        [['#ffffff', 6], ['#e5303a', 3.2]].forEach(function (cc) {
          ctx.strokeStyle = cc[0]; ctx.lineWidth = cc[1]; ctx.beginPath(); ctx.moveTo(lcx - cr2, lcy - cr2); ctx.lineTo(lcx + cr2, lcy + cr2); ctx.moveTo(lcx + cr2, lcy - cr2); ctx.lineTo(lcx - cr2, lcy + cr2); ctx.stroke();
        });
        ctx.restore();
      }
      // граница приземления
      ctx.save();
      ctx.lineJoin = 'round'; ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5; // белая подложка
      ctx.strokeRect(tp.x + 1.5, tp.y + 1.5, tb.w * cs - 3, tb.h * cs - 3);
      ctx.setLineDash([10, 6]); ctx.strokeStyle = WORLD === 1 ? '#E07A00' : '#FFAE22'; ctx.lineWidth = 3;
      ctx.strokeRect(tp.x + 1.5, tp.y + 1.5, tb.w * cs - 3, tb.h * cs - 3);
      ctx.restore();
    }
    // исходная (уезжающая) половина: яркость ~35 %, герои и цели тоже (герой затемняется в drawBoardView); светлая кромка
    ctx.save();
    ctx.fillStyle = 'rgba(14,10,24,0.65)'; ctx.fillRect(rg.x, rg.y, rg.w, rg.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.strokeRect(rg.x + 1, rg.y + 1, rg.w - 2, rg.h - 2);
    ctx.restore();
    // дуга-стрелка от линии сгиба в сторону движения: половина перелетает через линию
    var isVp = mv.axis === 'V', dirp = first ? 1 : -1, hing = isVp ? pos.x + mv.at * cs : pos.y + mv.at * cs;
    var ar = Math.min(cs * 0.9, (isVp ? rg.w : rg.h) * 0.45), lift = cs * 0.55, mid = isVp ? pos.y + bd.h * cs / 2 : pos.x + bd.w * cs / 2;
    var arrowAlpha = 1;
    (function () { // ряд (столбец) вдоль линии с наименьшей занятостью под стрелкой и в результате сгиба; при равенстве ближе к середине
      var nL = isVp ? bd.h : bd.w, best = -1, bestScore = 1e9, bd2 = 1e9, q, org = isVp ? pos.x : pos.y, u0 = Math.max(0, Math.floor((hing - ar - org) / cs)), u1 = Math.floor((hing + ar - org) / cs), u, sc2;
      var offU = isVp ? offC : offR, offV = isVp ? offR : offC;
      function occ(c) { return !!c && (!!c.conn || c.type === T.START || c.type === T.GOAL || c.type === TY_START2 || c.type === TY_GOAL2 || c.type === TY_KEY || c.type === TY_DOOR || c.type === T.PORTAL); }
      for (q = 0; q < nL; q++) {
        sc2 = 0;
        for (u = u0; u <= u1; u++) {
          if (isVp ? u >= bd.w : u >= bd.h) continue;
          if (occ(isVp ? B.cell(bd, u, q) : B.cell(bd, q, u))) sc2++;
          if (ns) { var rc = isVp ? B.cell(ns.board, u - offU, q - offV) : B.cell(ns.board, q - offV, u - offU); if (occ(rc)) sc2++; }
        }
        if (sc2 < bestScore || (sc2 === bestScore && Math.abs(q + 0.5 - nL / 2) < bd2)) { bestScore = sc2; bd2 = Math.abs(q + 0.5 - nL / 2); best = q; }
      }
      if (best >= 0) mid = (isVp ? pos.y : pos.x) + (best + 0.5) * cs;
      if (bestScore > 0) arrowAlpha = 0.55;
    })();
    var sx0 = hing - dirp * ar, sx1 = hing + dirp * ar;
    function P(u, v) { return isVp ? [u, v] : [v, u]; }
    var pa = P(sx0, mid), pc = P(hing, mid - lift * 2), pb = P(sx1, mid), tg = [pb[0] - pc[0], pb[1] - pc[1]], tl = Math.sqrt(tg[0] * tg[0] + tg[1] * tg[1]) || 1, ux = tg[0] / tl, uy = tg[1] / tl;
    ctx.save(); ctx.globalAlpha = arrowAlpha; ctx.lineCap = "round"; ctx.lineJoin = "round";
    [['rgba(255,255,255,0.95)', 7], ['#FFAE22', 3.5]].forEach(function (st2) {
      ctx.strokeStyle = st2[0]; ctx.fillStyle = st2[0]; ctx.lineWidth = st2[1];
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.quadraticCurveTo(pc[0], pc[1], pb[0], pb[1]); ctx.stroke();
      var hl = 11 + (st2[1] > 5 ? 3 : 0);
      ctx.beginPath(); ctx.moveTo(pb[0] + ux * (st2[1] > 5 ? 4 : 0), pb[1] + uy * (st2[1] > 5 ? 4 : 0)); ctx.lineTo(pb[0] - ux * hl - uy * hl * 0.6, pb[1] - uy * hl + ux * hl * 0.6); ctx.lineTo(pb[0] - ux * hl + uy * hl * 0.6, pb[1] - uy * hl - ux * hl * 0.6); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
  }

  // конфетти: бумажные обрывки, положение считается по времени (без накопления состояния)
  function drawConfetti(ctx, view) {
    var c = view.confetti, t = c.t, fadeStart = c.dur * 0.7;
    var alpha = t > fadeStart ? Math.max(0, 1 - (t - fadeStart) / (c.dur - fadeStart)) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (var i = 0; i < c.parts.length; i++) {
      var p = c.parts[i];
      var tq = t - (p.t0 || 0); if (tq < 0) continue;
      var x = p.x + p.vx * tq, y = p.y + p.vy * tq + 0.5 * 1300 * tq * tq, r = p.r + p.vr * tq;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(r);
      ctx.scale(1, Math.cos(r * 1.7));
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- кэш статичной доски (остров, лист, земля, декор) ----------
  var SC = { cv: null, key: '', last: '' };
  // герой уже прошёл через ключ (маршрут view.route/route2 до текущей точки walk/walk2 содержит клетку-ключ)
  // у каждого героя свой ключ: дверь открывается перед тем, кто его взял; ключ исчезает, когда его взял последний, кому он нужен по маршруту
  function keyPassed(view) {
    var pairs = [[view.route, view.walk], [view.route2, view.walk2]], k, j, b = view.state.board, needy = 0, needyDone = 0, anyDone = 0, anyNeedyDone = 0;
    for (k = 0; k < 2; k++) {
      var rt = pairs[k][0], wk = pairs[k][1];
      if (!rt || !wk || !rt.length) continue;
      var idx = rt.length - 1, hasDoor = false, passed = false;
      if (wk.p < 0.999 && rt.length > 1) { var sg = FW.Pathfinding.locate(rt, wk.p); idx = sg.i + (sg.fr >= 0.5 ? 1 : 0); }
      for (j = 0; j < rt.length; j++) { var kc = B.cell(b, rt[j].x, rt[j].y); if (kc && kc.type === TY_DOOR) hasDoor = true; if (j <= idx && kc && kc.type === TY_KEY) passed = true; }
      if (hasDoor) { needy++; if (passed) { needyDone++; anyNeedyDone++; } }
      if (passed) anyDone++;
    }
    KEY_TAKEN = needy > 0 ? needyDone === needy : anyDone > 0;
    DOOR_OPEN = needy > 0 ? anyNeedyDone > 0 : anyDone > 0;
  }

  function drawStaticBoard(ctx, view) {
    var b = view.state.board, cs = view.cs, pos = view.pos, dpr = view.dpr || 1;
    GOAL_TAKEN = !!(view.walk && view.walk.p >= 0.999);
    GOAL2_TAKEN = !!(view.walk2 && view.walk2.p >= 0.999); keyPassed(view);
    DIM = {}; DIMKEY = "";
    if (view.selected) {
      var da = arrowsFor(view, view.selected), dk, di, dj, dc0, dc1, dr0, dr1;
      for (dk = 0; dk < da.length; dk++) {
        dc0 = Math.floor((da[dk].cx - da[dk].hr - pos.x) / cs); dc1 = Math.floor((da[dk].cx + da[dk].hr - pos.x) / cs);
        dr0 = Math.floor((da[dk].cy - da[dk].hr - pos.y) / cs); dr1 = Math.floor((da[dk].cy + da[dk].hr - pos.y) / cs);
        for (di = dc0; di <= dc1; di++) for (dj = dr0; dj <= dr1; dj++) if (di >= 0 && dj >= 0 && di < b.w && dj < b.h) { DIM[di + "," + dj] = 1; }
      }
      DIMKEY = Object.keys(DIM).join(";");
    }
    REACH = view.reach || null; REACHKEY = REACH ? (REACH.a || []).map(function (q) { return q ? 1 : 0; }).join("") + "/" + (REACH.b || []).map(function (q) { return q ? 1 : 0; }).join("") : "";
    var key = [B.serialize(b), cs, dpr, WORLD, LEVEL_SEED, view.cssH, pos.x, pos.y, GOAL_TAKEN, GOAL2_TAKEN, KEY_TAKEN, DOOR_OPEN, DIMKEY, REACHKEY].join("|");
    var prevNP = NOPIN; NOPIN = true;
    if (key !== SC.last) { // кадр меняется (анимация): рисуем напрямую, кэш не строим
      SC.last = key;
      BOTTOM = view.cssH;
      drawRegion(ctx, b, pos, cs, fullReg(b), ALL_MG, 0, true);
    } else {
      if (SC.key !== key || !SC.cv) {
        var pad = Math.ceil(cs * 0.6 + 40), cw = Math.ceil(b.w * cs + 2 * pad), ch = Math.ceil(view.cssH - pos.y + pad);
        var cv = SC.cv || (SC.cv = document.createElement('canvas'));
        cv.width = Math.ceil(cw * dpr); cv.height = Math.ceil(ch * dpr);
        var c2 = cv.getContext('2d');
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        BOTTOM = view.cssH - (pos.y - pad);
        drawRegion(c2, b, { x: pad, y: pad }, cs, fullReg(b), ALL_MG, 0, true);
        SC.key = key; SC.pad = pad; SC.cw = cw; SC.ch = ch;
      }
      ctx.drawImage(SC.cv, pos.x - SC.pad, pos.y - SC.pad, SC.cw, SC.ch);
    }
    NOPIN = prevNP;
    BOTTOM = view.cssH;
  }

  // ---------- обычная доска ----------
  function drawBoardView(ctx, view) {
    var st = view.state, b = st.board, cs = view.cs, i, t = 0;
    drawStaticBoard(ctx, view);
    // булавки (покачиваются, поэтому не в кэше)
    for (var r = 0; r < b.h; r++) for (var c = 0; c < b.w; c++) {
      var cl = B.cell(b, c, r);
      if (cl.pin) drawPin(ctx, view.pos.x + c * cs, view.pos.y + r * cs, cs, pinWobble(c, r), cl.conn, cl.type !== T.EMPTY);
    }

    // маршруты: первого героя жёлтый, второго (панда) бирюзовый; могут идти одновременно, маршрут может повторять клетки
    var rts = [[view.route, 'rgba(255,236,110,0.55)', 0.30], [view.route2, 'rgba(70,240,220,0.55)', 0.22]], ri;
    for (ri = 0; ri < 2; ri++) {
      var rt = rts[ri][0];
      if (!rt || rt.length <= 1) continue;
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = rts[ri][1]; ctx.lineWidth = cs * rts[ri][2];
      ctx.beginPath();
      for (i = 0; i < rt.length; i++) {
        var q = cellCenter(view, rt[i].x, rt[i].y);
        if (i === 0 || FW.Pathfinding.isJump(rt[i - 1], rt[i])) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
      ctx.restore();
    }


    var pm0 = view.previewMove || view.hoverMove; LINE_A = (pm0 && FW.Folding.canFold(st, pm0)) ? 0.3 : 1;
    // линии сгиба (линии, которые нельзя сложить ни в одну сторону, приглушены)
    var hintLine = view.hint ? view.hint.move : null;
    for (i = 0; i < st.lines.length; i++) {
      var ln = st.lines[i];
      var isSel = sameLine(ln, view.selected);
      var isHint = sameLine(ln, hintLine);
      var dim = arrowsFor(view, ln).length === 0;
      if (isSel) drawLine(ctx, view, ln, true, 1, 0, dim);
      else if (isHint) drawLine(ctx, view, ln, true, view.hint.alpha, view.time, false);
      else drawLine(ctx, view, ln, false, 1, 0, dim);
    }

    // выбранная линия: лёгкая заливка допустимых половин
    var arrows = view.selected ? arrowsFor(view, view.selected) : [];
    for (i = 0; i < arrows.length; i++) {
      var rg = arrows[i].region;
      ctx.fillStyle = 'rgba(255,214,120,0.14)';
      ctx.fillRect(rg.x, rg.y, rg.w, rg.h);
    }

    // половина, которая СЕЙЧАС поедет (свайп начат / нажата или под курсором кнопка): реальный результат сгиба
    var pm = view.previewMove || view.hoverMove, pmv = pm;
    if (pm && FW.Folding.canFold(st, pm)) drawPreview(ctx, view, pm);

    if (!view.previewMove) { // на свайпе стрелки скрыты
      for (i = 0; i < arrows.length; i++) {
        var am = arrows[i].move, hv = view.hoverMove && view.hoverMove.side === am.side && view.hoverMove.axis === am.axis && view.hoverMove.at === am.at;
        drawArrow(ctx, arrows[i], '#FFAE22', 0, true, hv ? 1 : 0.95);
      }
    }

    // подсказка
    if (view.hint) {
      var ha = arrowFor(view, view.hint.move);
      ctx.save();
      ctx.globalAlpha = view.hint.alpha;
      ctx.fillStyle = 'rgba(255,200,40,0.30)';
      ctx.fillRect(ha.region.x, ha.region.y, ha.region.w, ha.region.h);
      drawArrow(ctx, ha, '#FFAE22', view.time, true);
      ctx.restore();
    }

    // персонаж
    for (var who = 0; who < 2; who++) {
      var cp = charPosition(view, who === 1);
      if (who === 1 && !findCell(b, TY_START2)) continue;
      if (cp && cp.scale > 0.03) {
        var dimH = 1, hc = findCell(b, who === 1 ? TY_START2 : T.START);
        if (pmv && hc && !(view.walk && who === 0) && !(view.walk2 && who === 1) && FW.Folding.canFold(st, pmv)) {
          var mc = movCells(b, pmv);
          if (hc.x >= mc.c0 && hc.x < mc.c1 && hc.y >= mc.r0 && hc.y < mc.r1) dimH = 0.35; // герой исходной половины приглушён
        }
        ctx.save(); ctx.globalAlpha = dimH; ctx.translate(cp.x, cp.y); ctx.scale(cp.scale, cp.scale);
        drawCharacter(ctx, 0, 0, cs, t, cp.hop, who === 1 ? 'panda' : 'fox', who === 1 ? null : view.outfit);
        ctx.restore();
      }
    }
  }

  // одна клетка для палитры редактора: symbol - символ карты или 'pin'; рисует в (x, y) размером size
  function drawTile(ctx, symbol, x, y, size, world) {
    var prev = TH, prevSeed = LEVEL_SEED, prevW = WORLD, pn = NOPIN, kt = KEY_TAKEN, dop = DOOR_OPEN, g2 = GOAL2_TAKEN, gt = GOAL_TAKEN;
    REACH = null; ROAD_REACH = ""; TH = FW.Themes.get(world || 0); WORLD = world || 0; LEVEL_SEED = 3; NOPIN = false; KEY_TAKEN = false; DOOR_OPEN = false; GOAL2_TAKEN = false; GOAL_TAKEN = false;
    ctx.save();
    try {
      var pin = symbol === 'pin', bd = B.parseMap([pin ? '.' : symbol], pin ? [{ x: 0, y: 0 }] : undefined), cl = B.cell(bd, 0, 0);
      ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
      drawTileBase(ctx, cl, x, y, size, 0, 0, bd, 0, 0);
      drawTileObj(ctx, cl, x, y, size, 0, bd, 0, 0);
      if (symbol === 'S' || symbol === 's') drawCharacter(ctx, x + size / 2, y + size / 2 + size * 0.06, size, 0, 0, symbol === 's' ? 'panda' : 'fox');
    } catch (e) { ctx.fillStyle = '#c33'; ctx.fillRect(x, y, size, size); }
    ctx.restore();
    TH = prev; LEVEL_SEED = prevSeed; WORLD = prevW; NOPIN = pn; KEY_TAKEN = kt; DOOR_OPEN = dop; GOAL2_TAKEN = g2; GOAL_TAKEN = gt;
  }

  // мини-иконка мира для меню: плитка земли с дорожкой, препятствием и декором (рисуется на маленьком canvas)
  function drawIcon(ctx, world, size) {
    var prev = TH, prevSeed = LEVEL_SEED;
    TH = FW.Themes.get(world); LEVEL_SEED = 7;
    var s = size, r = s * 0.16;
    ctx.save();
    rrect(ctx, 1, 1, s - 2, s - 2, r); ctx.clip();
    ctx.fillStyle = TH.ground[0]; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = TH.ground[1]; ctx.fillRect(0, s / 2, s, s / 2);
    drawRoad(ctx, B.LEFT | B.DOWN, 0, 0, s, false);
    drawObstacle(ctx, s * 0.5, s * 0.02, s * 0.5);
    var d = TH.decor[0];
    DECOR[d.k](ctx, s * 0.72, s * 0.78, s * 0.9, d.c);
    ctx.restore();
    ctx.strokeStyle = TH.road[0]; ctx.lineWidth = 2; rrect(ctx, 1, 1, s - 2, s - 2, r); ctx.stroke();
    TH = prev; LEVEL_SEED = prevSeed;
  }

  // вспышка мешающих клеток: тонкая красная рамка, маленький значок запрета в углу клетки (предметы видны), короткая стрелка от движущейся
  // клетки к неподвижной, красная линия сгиба (view.blocked.move); затухание по view.blocked.t (0..1)
  function drawBlocked(ctx, view) {
    var bl = view.blocked, cs = view.cs, pos = view.pos, a = Math.max(0, 1 - bl.t), k, mv = bl.move, bd = view.state && view.state.board;
    if (!bl.cells || !bl.cells.length || a <= 0) return;
    a = a * a * (3 - 2 * a);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (mv && bd) { // линия этого сгиба красная
      var vx = mv.axis === 'V';
      ctx.globalAlpha = a; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.beginPath();
      if (vx) { ctx.moveTo(pos.x + mv.at * cs, pos.y); ctx.lineTo(pos.x + mv.at * cs, pos.y + bd.h * cs); } else { ctx.moveTo(pos.x, pos.y + mv.at * cs); ctx.lineTo(pos.x + bd.w * cs, pos.y + mv.at * cs); }
      ctx.stroke(); ctx.strokeStyle = '#ff2a3c'; ctx.lineWidth = 4; ctx.stroke();
    }
    var mc = null, sc = null;
    for (k = 0; k < bl.cells.length; k++) {
      var c = bl.cells[k], x = pos.x + c.x * cs, y = pos.y + c.y * cs;
      ctx.globalAlpha = a * 0.1; ctx.fillStyle = '#ff2a3c'; ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
      ctx.globalAlpha = a; ctx.strokeStyle = '#ff2a3c'; ctx.lineWidth = Math.max(2, cs * 0.04); ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
      var ix = x + cs - cs * 0.2, iy = y + cs * 0.2, rr = cs * 0.095;
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(ix, iy, rr * 1.3, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e0192d'; ctx.lineWidth = Math.max(1.6, cs * 0.03);
      ctx.beginPath(); ctx.arc(ix, iy, rr, 0, TAU); ctx.moveTo(ix - rr * 0.7, iy - rr * 0.7); ctx.lineTo(ix + rr * 0.7, iy + rr * 0.7); ctx.stroke();
      if (mv) {
        var moving = mv.axis === 'V' ? (mv.side === 'left' ? c.x < mv.at : c.x >= mv.at) : (mv.side === 'top' ? c.y < mv.at : c.y >= mv.at);
        if (moving && !mc) mc = c; else if (!moving && !sc) sc = c;
      }
    }
    if (mc && sc) { // короткая стрелка от движущейся клетки к неподвижной
      var x0 = pos.x + (mc.x + 0.5) * cs, y0 = pos.y + (mc.y + 0.5) * cs, x1 = pos.x + (sc.x + 0.5) * cs, y1 = pos.y + (sc.y + 0.5) * cs, dx = x1 - x0, dy = y1 - y0, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      var sx0 = x0 + dx * cs * 0.3, sy0 = y0 + dy * cs * 0.3, sx1 = x1 - dx * cs * 0.3, sy1 = y1 - dy * cs * 0.3, hl = cs * 0.12;
      if ((sx1 - sx0) * dx + (sy1 - sy0) * dy > cs * 0.12) {
        [['rgba(255,255,255,0.95)', 6], ['#ff2a3c', 3]].forEach(function (st) {
          ctx.globalAlpha = a; ctx.strokeStyle = st[0]; ctx.lineWidth = st[1]; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(sx1, sy1);
          ctx.moveTo(sx1 - dx * hl - dy * hl * 0.7, sy1 - dy * hl + dx * hl * 0.7); ctx.lineTo(sx1, sy1); ctx.lineTo(sx1 - dx * hl + dy * hl * 0.7, sy1 - dy * hl - dx * hl * 0.7); ctx.stroke();
        });
      }
    }
    ctx.restore();
  }
  // знак разрыва в тупике (view.dead): красный крестик в белом кружке на стыке площадки героя без маршрута и соседней несоединённой дороги; статично
  function drawDeadMarks(ctx, view) {
    var bd = view.state.board, cs = view.cs, pos = view.pos, ms = view.missing || {}, hs = [[T.START, ms.a], [TY_START2, ms.b]], hi, i, j, d;
    var dirs = [[B.UP, 0, -1], [B.RIGHT, 1, 0], [B.DOWN, 0, 1], [B.LEFT, -1, 0]];
    for (hi = 0; hi < hs.length; hi++) {
      if (!hs[hi][1]) continue;
      for (j = 0; j < bd.h; j++) for (i = 0; i < bd.w; i++) {
        var c = B.cell(bd, i, j); if (!c || c.type !== hs[hi][0]) continue;
        for (d = 0; d < 4; d++) {
          var nb = B.cell(bd, i + dirs[d][1], j + dirs[d][2]);
          if (!nb || (nb.type !== T.PATH && nb.type !== T.BRIDGE) || !nb.conn) continue;
          if ((c.conn & dirs[d][0]) && (nb.conn & B.opposite(dirs[d][0]))) continue; // уже соединены
          var mx = pos.x + (i + 0.5 + dirs[d][1] * 0.5) * cs, my = pos.y + (j + 0.5 + dirs[d][2] * 0.5) * cs, r = cs * 0.14;
          ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(mx + 1, my + 2, r * 1.2, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, r * 1.2, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#e0192d'; ctx.lineWidth = Math.max(2.2, cs * 0.045); ctx.lineCap = 'round'; ctx.beginPath();
          ctx.moveTo(mx - r * 0.55, my - r * 0.55); ctx.lineTo(mx + r * 0.55, my + r * 0.55); ctx.moveTo(mx + r * 0.55, my - r * 0.55); ctx.lineTo(mx - r * 0.55, my + r * 0.55); ctx.stroke();
          ctx.restore();
          d = 4; // один знак на героя
        }
      }
    }
  }

  function render(ctx, view) {
    WORLD = view.world || 0;
    TH = FW.Themes.get(WORLD);
    LEVEL_SEED = view.levelId || 1;
    WOB = wobbleFor(view); BOTTOM = view.cssH;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.cssW, view.cssH);
    if (view.foldAnim) drawFoldAnim(ctx, view);
    else drawBoardView(ctx, view);
    if (view.dead && view.state && !view.foldAnim) drawDeadMarks(ctx, view);
    if (view.blocked && !view.foldAnim) drawBlocked(ctx, view);
    if (view.confetti) drawConfetti(ctx, view);
  }

  FW.Renderer = {
    render: render, drawTile: drawTile, heroBounds: heroBounds, islandRoadPoint: islandRoadPoint, drawIcon: drawIcon, drawIsland2D: drawIsland2D, drawHero: drawHero, islandHeroSpot: islandHeroSpot, centerPos: centerPos, fitCs: fitCs, foldGeometry: foldGeometry, cellCenter: cellCenter,
    lineGeometry: lineGeometry, arrowAnchor: arrowAnchor, arrowsFor: arrowsFor, arrowFor: arrowFor, hitLine: hitLine,
    moveRegion: moveRegion, sameLine: sameLine, margin: margin
  };
})(window.FW = window.FW || {});
