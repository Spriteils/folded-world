// renderer.js - только рисование и геометрия для попаданий. Состояние не меняет.
// view = { cssW, cssH, cs, time, state, pos:{x,y}, selected, hoverMove, hint:{move,alpha}|null,
//          route:[{x,y}]|null, walk:{p}|null, foldAnim:{fromBoard,toBoard,move,p,reverse}|null }
(function (FW) {
  'use strict';
  var B = FW.Board, T = B.TYPES;
  var TAU = Math.PI * 2;

  var TH = FW.Themes.get(0); // активная тема (задаётся в render)

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function ease(t) { return FW.Animations.easeInOutCubic(clamp(t, 0, 1)); }
  function margin(cs) { return cs * 0.14; }

  // доска чуть выше центра: снизу висит островок
  function centerPos(view, board) {
    return { x: (view.cssW - board.w * view.cs) / 2, y: (view.cssH - board.h * view.cs) / 2 - view.cs * 0.22 };
  }

  // размер клетки, при котором доска (с полями и островком) помещается в область
  function fitCs(board, cssW, cssH) {
    var byW = (cssW - 32) / (board.w + 0.3), byH = (cssH - 24) / (board.h + 0.9);
    var cap = Math.min(Math.floor(0.30 * Math.min(cssW, cssH)), 150);
    return Math.max(20, Math.floor(Math.min(byW, byH, cap)));
  }

  // параметры текущего кадра (мир и номер уровня для декора)
  var WORLD = 0, LEVEL_SEED = 1;

  function cellCenter(view, x, y) {
    return { x: view.pos.x + (x + 0.5) * view.cs, y: view.pos.y + (y + 0.5) * view.cs };
  }

  // ---------- плитки ----------
  function drawRoad(ctx, mask, x, y, s, plaza) {
    var cx = x + s / 2, cy = y + s / 2;
    var dirs = [[B.UP, 0, -1], [B.RIGHT, 1, 0], [B.DOWN, 0, 1], [B.LEFT, -1, 0]];
    function pass(color, width) {
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'butt';
      ctx.beginPath();
      for (var i = 0; i < dirs.length; i++) {
        if (mask & dirs[i][0]) {
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + dirs[i][1] * s / 2, cy + dirs[i][2] * s / 2);
        }
      }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, width / 2, 0, TAU); ctx.fill();
    }
    if (TH.roadGlow) pass(TH.roadGlow, s * 0.66);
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
    function seg(rx, ry, rw, rh, horizontal) {
      ctx.fillStyle = '#c28a52'; ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.beginPath();
      for (var i = 1; i < n; i++) {
        if (horizontal) { ctx.moveTo(rx + rw * i / n, ry); ctx.lineTo(rx + rw * i / n, ry + rh); }
        else { ctx.moveTo(rx, ry + rh * i / n); ctx.lineTo(rx + rw, ry + rh * i / n); }
      }
      ctx.stroke();
      ctx.strokeStyle = '#6b4423'; ctx.lineWidth = Math.max(2, s * 0.045);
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

  // ---------- препятствия (стиль из темы): всегда объёмный блок с тенью, двумя тонами и бликом ----------
  var OBSTACLES = {
    rock: function (ctx, cx, cy, s, c) {
      ctx.fillStyle = c[3];
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.22, s * 0.34, s * 0.12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.ellipse(cx + s * 0.1, cy + s * 0.05, s * 0.28, s * 0.22, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.ellipse(cx - s * 0.14, cy + s * 0.1, s * 0.2, s * 0.17, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[2];
      ctx.beginPath(); ctx.ellipse(cx + s * 0.04, cy - s * 0.05, s * 0.1, s * 0.05, -0.4, 0, TAU); ctx.fill();
    },
    iceblock: function (ctx, cx, cy, s, c) { // ледяная глыба: гранёный кристалл
      ctx.fillStyle = c[3];
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.26, s * 0.34, s * 0.1, 0, 0, TAU); ctx.fill();
      function poly(pts, col) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx + pts[0] * s, cy + pts[1] * s);
        for (var i = 2; i < pts.length; i += 2) ctx.lineTo(cx + pts[i] * s, cy + pts[i + 1] * s);
        ctx.closePath(); ctx.fill();
      }
      poly([-0.3, 0.24, -0.34, -0.02, -0.12, -0.3, 0.08, -0.26, 0.04, 0.24], c[1]);
      poly([0.04, 0.24, 0.08, -0.26, 0.3, -0.12, 0.34, 0.2], c[0]);
      poly([-0.12, -0.3, 0.08, -0.26, 0.0, -0.06, -0.22, -0.04], 'rgba(255,255,255,0.55)');
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.5, s * 0.035); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - s * 0.22, cy + s * 0.12); ctx.lineTo(cx - s * 0.2, cy - s * 0.04); ctx.stroke();
    },
    mushroom: function (ctx, cx, cy, s, c) { // большой гриб
      ctx.fillStyle = c[3];
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.27, s * 0.3, s * 0.09, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#efe6d2'; ctx.fillRect(cx - s * 0.1, cy + s * 0.02, s * 0.2, s * 0.26);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(cx + s * 0.02, cy + s * 0.02, s * 0.08, s * 0.26);
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.02, s * 0.36, s * 0.26, 0, Math.PI, TAU); ctx.lineTo(cx + s * 0.36, cy + s * 0.04);
      ctx.quadraticCurveTo(cx, cy + s * 0.12, cx - s * 0.36, cy + s * 0.04); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.ellipse(cx - s * 0.08, cy - s * 0.08, s * 0.26, s * 0.14, -0.1, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = c[2];
      ctx.beginPath(); ctx.arc(cx - s * 0.16, cy - s * 0.12, s * 0.05, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + s * 0.12, cy - s * 0.06, s * 0.04, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + s * 0.02, cy - s * 0.18, s * 0.035, 0, TAU); ctx.fill();
    },
    stormcloud: function (ctx, cx, cy, s, c) { // грозовая туча: тёмные пухлые клубы и молния
      ctx.fillStyle = c[3];
      ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.27, s * 0.34, s * 0.09, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.arc(cx - s * 0.2, cy + s * 0.06, s * 0.17, 0, TAU); ctx.arc(cx + s * 0.2, cy + s * 0.08, s * 0.16, 0, TAU);
      ctx.arc(cx, cy - s * 0.08, s * 0.21, 0, TAU); ctx.fill();
      ctx.fillRect(cx - s * 0.2, cy + s * 0.06, s * 0.4, s * 0.17);
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.arc(cx - s * 0.08, cy - s * 0.13, s * 0.13, 0, TAU); ctx.arc(cx - s * 0.22, cy + s * 0.02, s * 0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = c[2];
      ctx.beginPath(); ctx.ellipse(cx - s * 0.1, cy - s * 0.18, s * 0.06, s * 0.03, -0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#b8860b'; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx + s * 0.06, cy - s * 0.02); ctx.lineTo(cx - s * 0.04, cy + s * 0.12); ctx.lineTo(cx + s * 0.02, cy + s * 0.12);
      ctx.lineTo(cx - s * 0.05, cy + s * 0.27); ctx.lineTo(cx + s * 0.12, cy + s * 0.07); ctx.lineTo(cx + s * 0.05, cy + s * 0.07); ctx.closePath(); ctx.fill(); ctx.stroke();
    },
    moonrock: function (ctx, cx, cy, s, c) { // лунная глыба: угловатый тёмный камень с бирюзовой кромкой света
      ctx.fillStyle = c[3];
      ctx.beginPath(); ctx.ellipse(cx + s * 0.03, cy + s * 0.27, s * 0.35, s * 0.09, 0, 0, TAU); ctx.fill();
      function poly(pts, col) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx + pts[0] * s, cy + pts[1] * s);
        for (var i = 2; i < pts.length; i += 2) ctx.lineTo(cx + pts[i] * s, cy + pts[i + 1] * s);
        ctx.closePath(); ctx.fill();
      }
      poly([-0.32, 0.24, -0.34, 0.0, -0.14, -0.26, 0.12, -0.3, 0.32, -0.06, 0.34, 0.24], c[0]);
      poly([-0.34, 0.0, -0.14, -0.26, 0.12, -0.3, 0.0, -0.06, -0.12, 0.1], c[1]);
      poly([0.12, -0.3, 0.32, -0.06, 0.1, 0.0, 0.0, -0.06], 'rgba(255,255,255,0.14)');
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-0.34 * s + cx, cy); ctx.lineTo(cx - s * 0.14, cy - s * 0.26); ctx.lineTo(cx + s * 0.12, cy - s * 0.3); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(cx + s * 0.14, cy + s * 0.1, s * 0.07, s * 0.045, 0, 0, TAU); ctx.fill();
    }
  };

  function drawObstacle(ctx, x, y, s) {
    var o = TH.obstacle;
    OBSTACLES[o.style](ctx, x + s / 2, y + s / 2, s, o.c);
  }

  function drawFlag(ctx, x, y, s) {
    var px = x + s * 0.28, top = y + s * 0.12, bot = y + s * 0.5;
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = Math.max(2, s * 0.045); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, bot); ctx.lineTo(px, top); ctx.stroke();
    ctx.fillStyle = '#e8453c';
    ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px + s * 0.25, top + s * 0.09); ctx.lineTo(px, top + s * 0.18);
    ctx.closePath(); ctx.fill();
  }

  function drawGoal(ctx, x, y, s, t) {
    var cx = x + s / 2, cy = y + s / 2;
    var pulse = 0.5 + 0.5 * Math.sin(t * 3);
    var g = ctx.createRadialGradient(cx, cy, s * 0.04, cx, cy, s * (0.38 + 0.06 * pulse));
    g.addColorStop(0, 'rgba(255,240,150,0.95)');
    g.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.46, 0, TAU); ctx.fill();
    var ro = s * 0.25, ri = s * 0.11;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 === 0 ? ro : ri, a = -Math.PI / 2 + i * Math.PI / 5;
      var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.strokeStyle = '#e0a000'; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineJoin = 'round'; ctx.stroke();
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

  // булавка: круглая красная головка с бликом и тенью в правом нижнем углу клетки (не закрывает дорогу и флаг старта); wob - покачивание -1..1
  function drawPin(ctx, x, y, s, wob) {
    var r = Math.max(5, s * 0.105), px = x + s * 0.825 + wob * s * 0.04, py = y + s * 0.825;
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(px + r * 0.45, py + r * 0.6, r * 0.95, r * 0.7, 0.4, 0, TAU); ctx.fill();
    var g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.1, px, py, r);
    g.addColorStop(0, '#ff7a7a'); g.addColorStop(0.55, '#e0202c'); g.addColorStop(1, '#a30d1c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#650812'; ctx.lineWidth = Math.max(1, s * 0.022);
    ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(px - r * 0.38, py - r * 0.4, r * 0.28, r * 0.18, -0.7, 0, TAU); ctx.fill();
  }

  // ---------- декор пустых клеток: набор и веса берутся из темы ----------
  var DECOR = {
    tree: function (ctx, px, py, s, c) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.13, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.fillRect(px - s * 0.025, py - s * 0.02, s * 0.05, s * 0.13);
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px, py - s * 0.07, s * 0.14, 0, TAU); ctx.fill();
      ctx.fillStyle = c[2]; ctx.beginPath(); ctx.arc(px - s * 0.04, py - s * 0.11, s * 0.08, 0, TAU); ctx.fill();
    },
    bush: function (ctx, px, py, s, c) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.07, s * 0.15, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, py, s * 0.14, s * 0.09, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px - s * 0.04, py - s * 0.03, s * 0.08, s * 0.05, 0, 0, TAU); ctx.fill();
    },
    flowers: function (ctx, px, py, s, c) {
      for (var k = 0; k < 3; k++) {
        ctx.fillStyle = c[k % c.length];
        ctx.beginPath(); ctx.arc(px + (k - 1) * s * 0.09, py + (k % 2) * s * 0.05, s * 0.035, 0, TAU); ctx.fill();
      }
    },
    house: function (ctx, px, py, s, c) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.15, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.fillRect(px - s * 0.1, py - s * 0.04, s * 0.2, s * 0.14);
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.moveTo(px - s * 0.13, py - s * 0.03); ctx.lineTo(px, py - s * 0.15); ctx.lineTo(px + s * 0.13, py - s * 0.03); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c[2]; ctx.fillRect(px - s * 0.02, py + s * 0.03, s * 0.04, s * 0.07);
    },
    tuft: function (ctx, px, py, s, c) {
      ctx.strokeStyle = c[0]; ctx.lineWidth = Math.max(1.2, s * 0.025);
      ctx.beginPath();
      for (var k = -1; k <= 1; k++) { ctx.moveTo(px + k * s * 0.04, py + s * 0.04); ctx.lineTo(px + k * s * 0.07, py - s * 0.05); }
      ctx.stroke();
    },
    cactus: function (ctx, px, py, s, c) {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.12, s * 0.035, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = c[0]; ctx.lineCap = 'round'; ctx.lineWidth = s * 0.07;
      ctx.beginPath(); ctx.moveTo(px, py + s * 0.08); ctx.lineTo(px, py - s * 0.12);
      ctx.moveTo(px, py - s * 0.01); ctx.lineTo(px - s * 0.09, py - s * 0.01); ctx.lineTo(px - s * 0.09, py - s * 0.08);
      ctx.moveTo(px, py + s * 0.02); ctx.lineTo(px + s * 0.09, py + s * 0.02); ctx.lineTo(px + s * 0.09, py - s * 0.04);
      ctx.stroke();
      ctx.strokeStyle = c[1]; ctx.lineWidth = s * 0.022;
      ctx.beginPath(); ctx.moveTo(px - s * 0.015, py + s * 0.06); ctx.lineTo(px - s * 0.015, py - s * 0.1); ctx.stroke();
      ctx.fillStyle = c[2]; ctx.beginPath(); ctx.arc(px, py - s * 0.13, s * 0.025, 0, TAU); ctx.fill();
    },
    pebbles: function (ctx, px, py, s, c) {
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, py, s * 0.07, s * 0.045, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px + s * 0.1, py + s * 0.04, s * 0.045, s * 0.03, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(px - s * 0.08, py + s * 0.05, s * 0.035, s * 0.025, 0, 0, TAU); ctx.fill();
    },
    ruin: function (ctx, px, py, s, c) { // обломок колонны
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.15, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.fillRect(px - s * 0.07, py - s * 0.08, s * 0.14, s * 0.18);
      ctx.fillStyle = c[1]; ctx.fillRect(px + s * 0.02, py - s * 0.08, s * 0.05, s * 0.18);
      ctx.fillStyle = c[0]; ctx.fillRect(px - s * 0.1, py - s * 0.12, s * 0.2, s * 0.05);
      ctx.fillStyle = c[1]; ctx.fillRect(px + s * 0.08, py + s * 0.07, s * 0.1, s * 0.04);
    },
    shard: function (ctx, px, py, s, c) { // черепок
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.moveTo(px - s * 0.08, py + s * 0.04); ctx.lineTo(px - s * 0.02, py - s * 0.06); ctx.lineTo(px + s * 0.08, py - s * 0.01); ctx.lineTo(px + s * 0.04, py + s * 0.06); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.moveTo(px - s * 0.02, py - s * 0.06); ctx.lineTo(px + s * 0.08, py - s * 0.01); ctx.lineTo(px + s * 0.01, py); ctx.closePath(); ctx.fill();
    },
    fir: function (ctx, px, py, s, c) { // заснеженная ёлка
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.13, s * 0.04, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[2]; ctx.fillRect(px - s * 0.02, py + s * 0.03, s * 0.04, s * 0.07);
      for (var k = 0; k < 3; k++) {
        var w = s * (0.14 - k * 0.035), top = py - s * (0.02 + k * 0.08);
        ctx.fillStyle = c[0];
        ctx.beginPath(); ctx.moveTo(px - w, top + s * 0.08); ctx.lineTo(px, top - s * 0.06); ctx.lineTo(px + w, top + s * 0.08); ctx.closePath(); ctx.fill();
        ctx.fillStyle = c[1];
        ctx.beginPath(); ctx.moveTo(px - w * 0.55, top + s * 0.02); ctx.lineTo(px, top - s * 0.06); ctx.lineTo(px + w * 0.55, top + s * 0.02);
        ctx.lineTo(px + w * 0.2, top + s * 0.035); ctx.lineTo(px - w * 0.2, top + s * 0.03); ctx.closePath(); ctx.fill();
      }
    },
    drift: function (ctx, px, py, s, c) { // сугроб
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px + s * 0.01, py + s * 0.03, s * 0.17, s * 0.07, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px - s * 0.01, py, s * 0.15, s * 0.065, 0, 0, TAU); ctx.fill();
    },
    crystal: function (ctx, px, py, s, c) { // ледяные кристаллы
      var xs = [-0.07, 0.0, 0.07], hs = [0.1, 0.17, 0.08];
      for (var k = 0; k < 3; k++) {
        var x = px + xs[k] * s, h = hs[k] * s, w = s * 0.045;
        ctx.fillStyle = c[0];
        ctx.beginPath(); ctx.moveTo(x - w, py + s * 0.06); ctx.lineTo(x, py + s * 0.06 - h); ctx.lineTo(x + w, py + s * 0.06); ctx.closePath(); ctx.fill();
        ctx.fillStyle = c[1];
        ctx.beginPath(); ctx.moveTo(x - w, py + s * 0.06); ctx.lineTo(x, py + s * 0.06 - h); ctx.lineTo(x - w * 0.1, py + s * 0.06); ctx.closePath(); ctx.fill();
      }
    },
    glowshroom: function (ctx, px, py, s, c) { // светящийся гриб
      var g = ctx.createRadialGradient(px, py - s * 0.03, 1, px, py - s * 0.03, s * 0.2);
      g.addColorStop(0, 'rgba(120,255,230,0.45)'); g.addColorStop(1, 'rgba(120,255,230,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py - s * 0.03, s * 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = c[2]; ctx.fillRect(px - s * 0.02, py - s * 0.02, s * 0.04, s * 0.1);
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, py - s * 0.02, s * 0.1, s * 0.07, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px - s * 0.03, py - s * 0.05, s * 0.018, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(px + s * 0.04, py - s * 0.04, s * 0.014, 0, TAU); ctx.fill();
    },
    glowflower: function (ctx, px, py, s, c) {
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.2, s * 0.025); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, py + s * 0.08); ctx.lineTo(px, py - s * 0.02); ctx.stroke();
      var g = ctx.createRadialGradient(px, py - s * 0.04, 1, px, py - s * 0.04, s * 0.17);
      g.addColorStop(0, 'rgba(255,170,240,0.5)'); g.addColorStop(1, 'rgba(255,170,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py - s * 0.04, s * 0.17, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      for (var k = 0; k < 5; k++) {
        var a = k * TAU / 5;
        ctx.beginPath(); ctx.arc(px + Math.cos(a) * s * 0.05, py - s * 0.04 + Math.sin(a) * s * 0.05, s * 0.036, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px, py - s * 0.04, s * 0.03, 0, TAU); ctx.fill();
    },
    menhir: function (ctx, px, py, s, c) { // камень с руной
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.12, s * 0.035, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.moveTo(px - s * 0.08, py + s * 0.1); ctx.lineTo(px - s * 0.06, py - s * 0.12); ctx.lineTo(px + s * 0.02, py - s * 0.17); ctx.lineTo(px + s * 0.08, py - s * 0.1); ctx.lineTo(px + s * 0.08, py + s * 0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.moveTo(px - s * 0.06, py - s * 0.12); ctx.lineTo(px + s * 0.02, py - s * 0.17); ctx.lineTo(px + s * 0.0, py + s * 0.1); ctx.lineTo(px - s * 0.08, py + s * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1.2, s * 0.025); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px - s * 0.02, py - s * 0.08); ctx.lineTo(px + s * 0.03, py - s * 0.02); ctx.lineTo(px - s * 0.03, py + s * 0.02); ctx.lineTo(px + s * 0.02, py + s * 0.07); ctx.stroke();
    },
    puff: function (ctx, px, py, s, c) { // облачко
      ctx.fillStyle = 'rgba(150,70,110,0.14)';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.08, s * 0.16, s * 0.035, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1];
      ctx.beginPath(); ctx.arc(px - s * 0.09, py + s * 0.02, s * 0.07, 0, TAU); ctx.arc(px + s * 0.09, py + s * 0.03, s * 0.065, 0, TAU); ctx.arc(px, py - s * 0.02, s * 0.09, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.arc(px - s * 0.09, py, s * 0.065, 0, TAU); ctx.arc(px + s * 0.09, py + s * 0.01, s * 0.06, 0, TAU); ctx.arc(px, py - s * 0.04, s * 0.085, 0, TAU); ctx.fill();
    },
    balloon: function (ctx, px, py, s, c) { // воздушный шар
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.beginPath(); ctx.moveTo(px - s * 0.05, py - s * 0.02); ctx.lineTo(px - s * 0.025, py + s * 0.07); ctx.moveTo(px + s * 0.05, py - s * 0.02); ctx.lineTo(px + s * 0.025, py + s * 0.07); ctx.stroke();
      ctx.fillStyle = c[2]; ctx.fillRect(px - s * 0.03, py + s * 0.07, s * 0.06, s * 0.04);
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, py - s * 0.08, s * 0.085, s * 0.1, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px, py - s * 0.08, s * 0.03, s * 0.1, 0, 0, TAU); ctx.fill();
    },
    sunspark: function (ctx, px, py, s, c) { // четырёхлучевая искра
      var r = s * 0.07;
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.moveTo(px, py - r * 1.8); ctx.lineTo(px + r * 0.35, py - r * 0.35); ctx.lineTo(px + r * 1.8, py); ctx.lineTo(px + r * 0.35, py + r * 0.35);
      ctx.lineTo(px, py + r * 1.8); ctx.lineTo(px - r * 0.35, py + r * 0.35); ctx.lineTo(px - r * 1.8, py); ctx.lineTo(px - r * 0.35, py - r * 0.35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.arc(px, py, r * 0.4, 0, TAU); ctx.fill();
    },
    crater: function (ctx, px, py, s, c) { // кратер
      ctx.fillStyle = c[1]; ctx.beginPath(); ctx.ellipse(px, py + s * 0.01, s * 0.15, s * 0.075, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0]; ctx.beginPath(); ctx.ellipse(px, py + s * 0.02, s * 0.12, s * 0.055, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = c[2]; ctx.lineWidth = Math.max(1, s * 0.02); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.01, s * 0.15, s * 0.075, 0, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
    },
    starspark: function (ctx, px, py, s, c) { // далёкая звёздочка
      var r = s * 0.05;
      var g = ctx.createRadialGradient(px, py, 1, px, py, s * 0.14);
      g.addColorStop(0, 'rgba(160,255,240,0.4)'); g.addColorStop(1, 'rgba(160,255,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, s * 0.14, 0, TAU); ctx.fill();
      ctx.fillStyle = c[0];
      ctx.beginPath(); ctx.moveTo(px, py - r * 2.2); ctx.lineTo(px + r * 0.4, py - r * 0.4); ctx.lineTo(px + r * 2.2, py); ctx.lineTo(px + r * 0.4, py + r * 0.4);
      ctx.lineTo(px, py + r * 2.2); ctx.lineTo(px - r * 0.4, py + r * 0.4); ctx.lineTo(px - r * 2.2, py); ctx.lineTo(px - r * 0.4, py - r * 0.4); ctx.closePath(); ctx.fill();
    }
  };

  function drawDecor(ctx, x, y, s, cx, cy) {
    var h = hash3(cx, cy, LEVEL_SEED);
    if (h % 100 >= TH.decorChance) return;
    var list = TH.decor, total = 0, i;
    for (i = 0; i < list.length; i++) total += list[i].w;
    var v = (h >>> 8) % total, d = list[0];
    for (i = 0; i < list.length; i++) { if (v < list[i].w) { d = list[i]; break; } v -= list[i].w; }
    var px = x + s * (0.3 + 0.4 * (((h >>> 12) % 100) / 100)), py = y + s * (0.42 + 0.3 * (((h >>> 20) % 100) / 100));
    ctx.lineCap = 'round';
    DECOR[d.k](ctx, px, py, s, d.c);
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

  function drawTile(ctx, cell, x, y, s, t, par, board, cx, cy) {
    var ty = cell.type;
    if (ty === T.WATER || ty === T.BRIDGE) {
      drawWater(ctx, x, y, s, t);
      drawShore(ctx, board, cx, cy, x, y, s);
    } else {
      ctx.fillStyle = par ? TH.ground[0] : TH.ground[1];
      ctx.fillRect(x, y, s, s);
    }
    if (ty === T.PATH) drawRoad(ctx, cell.conn, x, y, s, false);
    else if (ty === T.START) { drawRoad(ctx, connectedMask(board, cx, cy), x, y, s, true); drawFlag(ctx, x, y, s); }
    else if (ty === T.GOAL) { drawRoad(ctx, connectedMask(board, cx, cy), x, y, s, true); drawGoal(ctx, x, y, s, t); }
    else if (ty === T.PORTAL) { drawRoad(ctx, connectedMask(board, cx, cy), x, y, s, true); drawPortal(ctx, x, y, s); }
    else if (ty === T.BRIDGE) drawBridge(ctx, cell.conn, x, y, s);
    else if (ty === T.OBSTACLE) drawObstacle(ctx, x, y, s);
    else if (ty === T.EMPTY) drawDecor(ctx, x, y, s, cx, cy);
    // фаска: светлый верх-лево, тёмный низ-право + тонкий шов
    var bw = Math.max(1, Math.min(2, s * 0.03));
    ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(x, y, s, bw); ctx.fillRect(x, y, bw, s);
    ctx.fillStyle = 'rgba(0,0,0,0.13)'; ctx.fillRect(x, y + s - bw, s, bw); ctx.fillRect(x + s - bw, y, bw, s);
    ctx.strokeStyle = TH.seam; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    if (cell.pin) drawPin(ctx, x, y, s, pinWobble(cx, cy));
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

  // островок под доской: гранёный земляной клин (7 плоских граней, два тона), травяная кайма, тень на "земле"
  function drawIsland(ctx, rc, cs) {
    var ih = cs * 0.55, x = rc.x, y = rc.y + rc.h - 6, w = rc.w, i;
    ctx.save();
    ctx.translate(x + w / 2, y + ih + cs * 0.18);
    ctx.scale(1, 0.2);
    var gr = ctx.createRadialGradient(0, 0, 2, 0, 0, w * 0.62);
    gr.addColorStop(0, 'rgba(' + TH.island.shadow + ',0.32)'); gr.addColorStop(1, 'rgba(' + TH.island.shadow + ',0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, w * 0.62, 0, TAU); ctx.fill();
    ctx.restore();
    function P(fx, fy) { return [x + w * fx, y + ih * fy]; }
    var T0 = P(0.02, 0), T1 = P(0.26, 0), T2 = P(0.5, 0), T3 = P(0.74, 0), T4 = P(0.98, 0);
    var L0 = P(0.09, 0.5), L1 = P(0.29, 0.84), L2 = P(0.5, 1), L3 = P(0.71, 0.84), L4 = P(0.91, 0.5);
    var facets = [
      [T0, T1, L0], [T1, L1, L0], [T1, T2, L1], [T2, L2, L1], [T2, T3, L2], [T3, L3, L2], [T3, T4, L4, L3]
    ];
    var tones = TH.island.tones;
    for (i = 0; i < facets.length; i++) {
      var f = facets[i], j;
      ctx.fillStyle = tones[i];
      ctx.beginPath(); ctx.moveTo(f[0][0], f[0][1]);
      for (j = 1; j < f.length; j++) ctx.lineTo(f[j][0], f[j][1]);
      ctx.closePath(); ctx.fill();
    }
    // травяная кайма сверху (зубцами), обрезана по силуэту клина
    ctx.save();
    ctx.beginPath(); ctx.moveTo(T0[0], T0[1]); ctx.lineTo(T4[0], T4[1]); ctx.lineTo(L4[0], L4[1]);
    ctx.lineTo(L3[0], L3[1]); ctx.lineTo(L2[0], L2[1]); ctx.lineTo(L1[0], L1[1]); ctx.lineTo(L0[0], L0[1]);
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = TH.island.grass;
    ctx.beginPath(); ctx.moveTo(x, y - 8);
    for (i = 0; i <= 12; i++) ctx.lineTo(x + w * i / 12, y + ih * (i % 2 ? 0.17 : 0.1));
    ctx.lineTo(x + w, y - 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // толщина бумаги: тёмный торец снизу-справа, затем лист; shadow - мягкая тень от листа
  function drawSheet(ctx, rc, rounded, cs, shadow, thick) {
    var th = Math.max(3, Math.min(6, cs * 0.09));
    ctx.save();
    if (shadow) { ctx.shadowColor = 'rgba(40,25,5,0.5)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8; }
    ctx.fillStyle = thick ? TH.paperThick : TH.paper;
    var ox = thick ? th * 0.5 : 0, oy = thick ? th : 0;
    if (rounded) { rrect(ctx, rc.x + ox, rc.y + oy, rc.w, rc.h, cs * 0.12); ctx.fill(); }
    else ctx.fillRect(rc.x + ox, rc.y + oy, rc.w, rc.h);
    ctx.restore();
    if (thick) {
      ctx.fillStyle = TH.paper;
      if (rounded) { rrect(ctx, rc.x, rc.y, rc.w, rc.h, cs * 0.12); ctx.fill(); }
      else ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
    }
    ctx.strokeStyle = TH.paperEdge; ctx.lineWidth = 1.5;
    if (rounded) { rrect(ctx, rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2, cs * 0.12); ctx.stroke(); }
    else ctx.strokeRect(rc.x + 1, rc.y + 1, rc.w - 2, rc.h - 2);
  }

  function drawTiles(ctx, board, pos, cs, reg, t) {
    for (var r = reg.r0; r < reg.r1; r++) {
      for (var c = reg.c0; c < reg.c1; c++) {
        drawTile(ctx, B.cell(board, c, r), pos.x + c * cs, pos.y + r * cs, cs, t, (c + r) & 1, board, c, r);
      }
    }
  }

  function drawRegion(ctx, board, pos, cs, reg, mg, t, island) {
    var rc = regionRect(pos, cs, reg, mg);
    if (island) drawIsland(ctx, rc, cs);
    drawSheet(ctx, rc, mg.l && mg.r && mg.t && mg.b, cs, true, true);
    drawTiles(ctx, board, pos, cs, reg, t);
    if (island) { // свет сверху-слева
      var lg = ctx.createLinearGradient(rc.x, rc.y, rc.x + rc.w, rc.y + rc.h);
      lg.addColorStop(0, 'rgba(255,255,240,0.16)'); lg.addColorStop(0.5, 'rgba(255,255,240,0)'); lg.addColorStop(1, 'rgba(20,10,0,0.14)');
      ctx.fillStyle = lg; ctx.fillRect(pos.x, pos.y, (reg.c1 - reg.c0) * cs, (reg.r1 - reg.r0) * cs);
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

  // кнопка-стрелка: маленькая, стоит на линии у края доски (верхний конец вертикальной, левый - горизонтальной), на своей половине
  function arrowFor(view, mv) {
    var rg = moveRegion(view, mv), d = moveDir(mv), cs = view.cs, p = view.pos;
    var r = clamp(cs * 0.17, 11, 16), off = r * 1.15, cx, cy;
    if (mv.axis === 'V') {
      cx = p.x + mv.at * cs + (mv.side === 'left' ? -off : off);
      cy = p.y;
    } else {
      cx = p.x;
      cy = p.y + mv.at * cs + (mv.side === 'top' ? -off : off);
    }
    return { move: mv, region: rg, dx: d.dx, dy: d.dy, cx: cx, cy: cy, r: r, hr: r + 12 };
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
    var nudge = Math.sin(t * 6) * a.r * 0.18;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= alpha;
    ctx.translate(a.cx + a.dx * nudge, a.cy + a.dy * nudge);
    ctx.rotate(Math.atan2(a.dy, a.dx));
    var r = a.r;
    ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = color; ctx.lineWidth = strong ? 3 : 2.5; ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(r * 0.52, 0); ctx.lineTo(-r * 0.08, -r * 0.44); ctx.lineTo(-r * 0.08, -r * 0.17);
    ctx.lineTo(-r * 0.52, -r * 0.17); ctx.lineTo(-r * 0.52, r * 0.17); ctx.lineTo(-r * 0.08, r * 0.17);
    ctx.lineTo(-r * 0.08, r * 0.44);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // animT - время для бегущего пунктира (только у подсказки); у выбранной линии пунктир статичный
  // линия сгиба: тёмно-коричневый "надрез" 4px со скруглёнными концами и светлым бликом с одной стороны
  function drawLine(ctx, view, line, highlight, alpha, animT, dim) {
    var g = lineGeometry(view, line), vert = line.axis === 'V';
    var hx = vert ? -1.5 : 0, hy = vert ? 0 : -1.5;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = (highlight && alpha !== undefined ? alpha : 1) * (dim ? 0.4 : 1);
    if (highlight) {
      ctx.strokeStyle = TH.foldLine.glow; ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
    }
    ctx.strokeStyle = TH.foldLine.cut; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
    ctx.strokeStyle = TH.foldLine.edge; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(g.x1 + hx, g.y1 + hy); ctx.lineTo(g.x2 + hx, g.y2 + hy); ctx.stroke();
    ctx.restore();
  }

  // ---------- персонаж ----------
  function drawCharacter(ctx, cx, cy, s, t, hop) {
    var r = s * 0.19;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 1.05, r * (0.9 - hop / s), r * 0.32, 0, 0, TAU); ctx.fill();
    var y = cy - hop;
    ctx.fillStyle = '#c4631a';
    ctx.beginPath(); ctx.ellipse(cx - r * 0.45, y + r * 0.98, r * 0.3, r * 0.18, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.45, y + r * 0.98, r * 0.3, r * 0.18, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9a3c'; ctx.strokeStyle = '#c4631a'; ctx.lineWidth = Math.max(1.5, s * 0.025);
    ctx.beginPath(); ctx.arc(cx, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd7a8';
    ctx.beginPath(); ctx.ellipse(cx, y + r * 0.35, r * 0.6, r * 0.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b1b0e';
    ctx.beginPath(); ctx.arc(cx - r * 0.38, y - r * 0.15, r * 0.14, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.38, y - r * 0.15, r * 0.14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx - r * 0.34, y - r * 0.2, r * 0.05, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.42, y - r * 0.2, r * 0.05, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2b1b0e'; ctx.lineWidth = Math.max(1.2, s * 0.02); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, y + r * 0.1, r * 0.3, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }

  function findCell(board, type) {
    for (var i = 0; i < board.cells.length; i++) {
      if (board.cells[i].type === type) return { x: i % board.w, y: Math.floor(i / board.w) };
    }
    return null;
  }

  function charPosition(view) {
    var route = view.route;
    if (view.walk && route && route.length > 1) {
      var seg = FW.Pathfinding.locate(route, view.walk.p), i = seg.i, fr = seg.fr;
      var a = cellCenter(view, route[i].x, route[i].y), b = cellCenter(view, route[i + 1].x, route[i + 1].y);
      if (seg.jump) { // портал: сжимается в первом, вырастает во втором
        var half = fr < 0.5, q = half ? 1 - fr * 2 : (fr - 0.5) * 2, e2 = q * q * (3 - 2 * q);
        var at = half ? a : b;
        return { x: at.x, y: at.y + view.cs * 0.06, hop: 0, scale: e2 };
      }
      var hop = Math.abs(Math.sin(fr * Math.PI)) * view.cs * 0.14;
      return { x: a.x + (b.x - a.x) * fr, y: a.y + (b.y - a.y) * fr + view.cs * 0.06, hop: hop, scale: 1 };
    }
    var cell = view.walk && route && route.length ? route[route.length - 1] : findCell(view.state.board, T.START);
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

  function drawFoldAnim(ctx, view) {
    var a = view.foldAnim, g = foldGeometry(view, a), fb = a.fromBoard, tb = a.toBoard, mv = a.move;
    var cs = view.cs, t = 0, k = mv.at, isV = mv.axis === 'V'; // t = 0: плитки статичны (экономия батареи)
    var movingFirst = mv.side === 'left' || mv.side === 'top';
    var W = fb.w, H = fb.h, mov, fix, mgMov, mgFix, i;
    if (isV) {
      mov = movingFirst ? { c0: 0, c1: k, r0: 0, r1: H } : { c0: k, c1: W, r0: 0, r1: H };
      fix = movingFirst ? { c0: k, c1: W, r0: 0, r1: H } : { c0: 0, c1: k, r0: 0, r1: H };
      mgMov = movingFirst ? { l: 1, r: 0, t: 1, b: 1 } : { l: 0, r: 1, t: 1, b: 1 };
      mgFix = movingFirst ? { l: 0, r: 1, t: 1, b: 1 } : { l: 1, r: 0, t: 1, b: 1 };
    } else {
      mov = movingFirst ? { c0: 0, c1: W, r0: 0, r1: k } : { c0: 0, c1: W, r0: k, r1: H };
      fix = movingFirst ? { c0: 0, c1: W, r0: k, r1: H } : { c0: 0, c1: W, r0: 0, r1: k };
      mgMov = movingFirst ? { l: 1, r: 1, t: 1, b: 0 } : { l: 1, r: 1, t: 0, b: 1 };
      mgFix = movingFirst ? { l: 1, r: 1, t: 0, b: 1 } : { l: 1, r: 1, t: 1, b: 0 };
    }
    var p = clamp(a.p, 0, 1), e = ease(p);
    var fade = clamp((p - 0.8) / 0.2, 0, 1);

    drawRegion(ctx, fb, g.fromPos, cs, fix, mgFix, t, true);
    if (fade > 0) {
      ctx.save(); ctx.globalAlpha = fade;
      drawRegion(ctx, tb, g.toPos, cs, fullReg(tb), ALL_MG, t, false);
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

    // персонаж: на неподвижной половине стоит всегда; на движущейся едет на листе (theta < 90) и
    // появляется на новой клетке в конце сгиба
    var sc = findCell(fb, T.START), onMoving = false, tc = findCell(tb, T.START);
    if (sc) {
      onMoving = isV ? (movingFirst ? sc.x < k : sc.x >= k) : (movingFirst ? sc.y < k : sc.y >= k);
      var alpha = onMoving ? fade : 1;
      if (tc && alpha > 0.01) {
        ctx.save(); ctx.globalAlpha = alpha;
        drawCharacter(ctx, g.toPos.x + (tc.x + 0.5) * cs, g.toPos.y + (tc.y + 0.5) * cs + cs * 0.06, cs, t, 0);
        ctx.restore();
      }
    }

    // откидываемая половина. theta 0..90: лицевая сторона (плитки), 90..180: обратная (кремовая бумага).
    // Дальний от шарнира край поднимается к зрителю: масштаб поперёк 1 + 0.12 sin(theta).
    var theta = Math.PI * e;
    var sx = Math.cos(theta);
    var lift = 0.12 * Math.sin(theta);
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
    ctx.save();
    ctx.globalAlpha = 1 - fade;
    if (sx > 0.02) {
      var shade = 0.28 * (1 - sx) / 2;
      var N = 12, ov = clamp(1.6 / Math.max(sx, 0.05), 1.6, 12);
      for (i = 0; i < N; i++) {
        var s0 = lo + (hi - lo) * i / N, s1 = lo + (hi - lo) * (i + 1) / N;
        var f = Math.abs((s0 + s1) / 2 - hinge) / span, hs = 1 + lift * f;
        ctx.save();
        if (isV) {
          ctx.translate(hinge, crossC); ctx.scale(sx, hs); ctx.translate(-hinge, -crossC);
          ctx.beginPath(); ctx.rect(s0 - ov, rc.y - 4, (s1 - s0) + 2 * ov, rc.h + 8); ctx.clip();
        } else {
          ctx.translate(crossC, hinge); ctx.scale(hs, sx); ctx.translate(-crossC, -hinge);
          ctx.beginPath(); ctx.rect(rc.x - 4, s0 - ov, rc.w + 8, (s1 - s0) + 2 * ov); ctx.clip();
        }
        drawSheet(ctx, rc, false, cs, false, false);
        drawTiles(ctx, fb, g.fromPos, cs, mov, t);
        ctx.fillStyle = 'rgba(40,25,5,' + shade + ')';
        ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
        ctx.restore();
      }
      // персонаж едет на листе
      if (sc && onMoving) {
        var cu = isV ? g.fromPos.x + (sc.x + 0.5) * cs : g.fromPos.y + (sc.y + 0.5) * cs;
        var cv = isV ? g.fromPos.y + (sc.y + 0.5) * cs : g.fromPos.x + (sc.x + 0.5) * cs;
        var cp = mapPt(cu, cv);
        ctx.save();
        ctx.translate(cp[0], cp[1]);
        if (isV) ctx.scale(sx, 1); else ctx.scale(1, sx);
        drawCharacter(ctx, 0, cs * 0.06, cs, t, 0);
        ctx.restore();
      }
    } else if (sx <= 0.02) {
      // обратная сторона: кремовая бумага с лёгкой фактурой волокон, один цельный многоугольник (без швов)
      var back = Math.min(1, -sx + 0.05);
      ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]);
      ctx.closePath();
      var bg = ctx.createLinearGradient(q0[0], q0[1], q1[0], q1[1]);
      bg.addColorStop(0, '#e2d3a8'); bg.addColorStop(1, '#f0e4c0');
      ctx.fillStyle = bg; ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]); ctx.closePath();
      ctx.clip();
      ctx.strokeStyle = 'rgba(140,110,60,0.22)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (i = 0; i < 18; i++) {
        var fu = hinge + (far - hinge) * ((i * 0.173 + 0.05) % 1), fv = cross0 + (cross1 - cross0) * ((i * 0.431 + 0.11) % 1);
        var a1 = mapPt(fu, fv), a2 = mapPt(fu + (far - hinge) * 0.1, fv + (cross1 - cross0) * 0.025);
        ctx.moveTo(a1[0], a1[1]); ctx.lineTo(a2[0], a2[1]);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(60,40,10,' + (0.06 * back) + ')';
      ctx.fillRect(Math.min(q0[0], q1[0], q2[0], q3[0]) - 2, Math.min(q0[1], q1[1], q2[1], q3[1]) - 2, 4000, 4000);
      ctx.restore();
    }
    // светлая кромка свободного края листа + тонкая тень (толщина бумаги)
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(90,65,25,0.45)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1] + 1); ctx.lineTo(q2[0], q2[1] + 1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.stroke();
    ctx.restore();
  }

  // подъём половины: кремовая заливка и мягкая тень вдоль внешних краёв (у линии сгиба тени нет)
  function drawLift(ctx, view, mv) {
    var rg = moveRegion(view, mv), E = 40, ax, ay, aw, ah;
    if (mv.axis === 'V') {
      ay = rg.y - E; ah = rg.h + 2 * E;
      if (mv.side === 'left') { ax = rg.x - E; aw = E + rg.w; } else { ax = rg.x; aw = rg.w + E; }
    } else {
      ax = rg.x - E; aw = rg.w + 2 * E;
      if (mv.side === 'top') { ay = rg.y - E; ah = E + rg.h; } else { ay = rg.y; ah = rg.h + E; }
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(ax, ay, aw, ah); ctx.rect(rg.x, rg.y, rg.w, rg.h);
    ctx.clip('evenodd');
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#000';
    ctx.fillRect(rg.x, rg.y, rg.w, rg.h);
    ctx.restore();
    // неподвижную половину слегка затемняем
    var bd = view.state.board;
    ctx.save();
    ctx.beginPath(); ctx.rect(view.pos.x, view.pos.y, bd.w * view.cs, bd.h * view.cs); ctx.rect(rg.x, rg.y, rg.w, rg.h);
    ctx.clip('evenodd');
    ctx.fillStyle = 'rgba(30,20,10,0.16)'; ctx.fillRect(view.pos.x, view.pos.y, bd.w * view.cs, bd.h * view.cs);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,190,90,0.35)';
    ctx.fillRect(rg.x, rg.y, rg.w, rg.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(rg.x + 0.75, rg.y + 0.75, rg.w - 1.5, rg.h - 1.5);
  }

  // конфетти: бумажные обрывки, положение считается по времени (без накопления состояния)
  function drawConfetti(ctx, view) {
    var c = view.confetti, t = c.t, fadeStart = c.dur * 0.75;
    var alpha = t > fadeStart ? Math.max(0, 1 - (t - fadeStart) / (c.dur - fadeStart)) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (var i = 0; i < c.parts.length; i++) {
      var p = c.parts[i];
      var x = p.x + p.vx * t, y = p.y + p.vy * t + 0.5 * 1300 * t * t, r = p.r + p.vr * t;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(r);
      ctx.scale(1, Math.cos(r * 1.7));
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- обычная доска ----------
  function drawBoardView(ctx, view) {
    var st = view.state, b = st.board, cs = view.cs, i;
    var t = 0; // плитки и выбранная линия статичны: без постоянной перерисовки в простое
    drawRegion(ctx, b, view.pos, cs, fullReg(b), ALL_MG, t, true);

    // маршрут
    if (view.route && view.route.length > 1) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,236,110,0.55)'; ctx.lineWidth = cs * 0.30;
      ctx.beginPath();
      for (i = 0; i < view.route.length; i++) {
        var q = cellCenter(view, view.route[i].x, view.route[i].y);
        if (i === 0 || FW.Pathfinding.isJump(view.route[i - 1], view.route[i])) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
      ctx.restore();
    }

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
      ctx.fillStyle = 'rgba(255,214,120,0.16)';
      ctx.fillRect(rg.x, rg.y, rg.w, rg.h);
    }

    // половина, которая СЕЙЧАС поедет (свайп начат / нажата или под курсором кнопка): кремовая заливка + тень-подъём
    var pm = view.previewMove || view.hoverMove;
    if (pm && FW.Folding.canFold(st, pm)) drawLift(ctx, view, pm);

    if (!view.previewMove) { // на свайпе стрелки скрыты, видна только подсветка половины
      for (i = 0; i < arrows.length; i++) {
        var am = arrows[i].move, hv = view.hoverMove && view.hoverMove.side === am.side && view.hoverMove.axis === am.axis && view.hoverMove.at === am.at;
        drawArrow(ctx, arrows[i], '#e8890c', t, true, hv ? 1 : 0.62);
      }
    }

    // подсказка
    if (view.hint) {
      var ha = arrowFor(view, view.hint.move);
      ctx.save();
      ctx.globalAlpha = view.hint.alpha;
      ctx.fillStyle = 'rgba(255,200,40,0.30)';
      ctx.fillRect(ha.region.x, ha.region.y, ha.region.w, ha.region.h);
      drawArrow(ctx, ha, '#d97a00', view.time, true);
      ctx.restore();
    }

    // персонаж
    var cp = charPosition(view);
    if (cp && cp.scale > 0.03) {
      ctx.save(); ctx.translate(cp.x, cp.y); ctx.scale(cp.scale, cp.scale);
      drawCharacter(ctx, 0, 0, cs, t, cp.hop);
      ctx.restore();
    }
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

  function render(ctx, view) {
    WORLD = view.world || 0;
    TH = FW.Themes.get(WORLD);
    LEVEL_SEED = view.levelId || 1;
    WOB = wobbleFor(view);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.cssW, view.cssH);
    if (view.foldAnim) drawFoldAnim(ctx, view);
    else drawBoardView(ctx, view);
    if (view.confetti) drawConfetti(ctx, view);
  }

  FW.Renderer = {
    render: render, drawIcon: drawIcon, centerPos: centerPos, fitCs: fitCs, foldGeometry: foldGeometry, cellCenter: cellCenter,
    lineGeometry: lineGeometry, arrowsFor: arrowsFor, arrowFor: arrowFor, hitLine: hitLine,
    moveRegion: moveRegion, sameLine: sameLine, margin: margin
  };
})(window.FW = window.FW || {});
