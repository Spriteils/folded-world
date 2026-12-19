// scenery.js - статичный пейзаж-фон темы мира на отдельном canvas позади всего интерфейса.
// Рисуется один раз при смене мира или размера окна (никаких кадров и таймеров в простое).
// 2-3 плана low-poly силуэтов с контрастом к фону 8-15 %, 3-5 маленьких бумажных островков по краям.
// Свет везде один: сверху-слева, тени вниз-вправо.
(function (FW) {
  'use strict';

  // ---------- цвета ----------
  function rgb(h) {
    var n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hex(c) {
    function p(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + p(c[0]) + p(c[1]) + p(c[2]);
  }
  function mix(a, b, t) {
    var x = rgb(a), y = rgb(b);
    return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
  }
  function lum(h) { var c = rgb(h); return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // вид пейзажа и оттенки силуэтов по мирам: tint - цвет силуэта, lite - освещённая грань, dark - тень
  var KINDS = ['hills', 'dunes', 'peaks', 'mushrooms', 'clouds', 'moon', 'castle', 'city', 'reef', 'volcano', 'sakura', 'candy'];
  var PAL = [
    { tint: '#2f7a4a', lite: '#e4f7bf', dark: '#1f5236' }, // зелёный остров
    { tint: '#b96a2e', lite: '#fff0c4', dark: '#8a4a1c' }, // пустыня
    { tint: '#4f7fb2', lite: '#ffffff', dark: '#2c4f80' }, // ледяной остров
    { tint: '#1c1650', lite: '#a99be8', dark: '#0f0a35' }, // волшебный лес
    { tint: '#ffffff', lite: '#ffffff', dark: '#b05a86' }, // облачный край
    { tint: '#7f9cc0', lite: '#cfe8f4', dark: '#0f1830' }, // лунная долина
    { tint: '#7a4a5e', lite: '#ffe2b8', dark: '#43243a' }, // старый замок
    { tint: '#0b0d2c', lite: '#ffd98a', dark: '#05061a' }, // город фонарей
    { tint: '#1a6fa0', lite: '#bff6ee', dark: '#0a3a66' }, // подводный риф
    { tint: '#2a1420', lite: '#ff9a4a', dark: '#12060c' }, // вулкан
    { tint: '#c46a9a', lite: '#fff0f6', dark: '#7a3a6a' }, // сад сакуры
    { tint: '#d470b4', lite: '#ffffff', dark: '#8a4a9a' }  // карамельная страна
  ];
  var TARGET = [0.085, 0.115, 0.145]; // контраст планов к фону (доля от 255)

  function bgStops(world) { return FW.Themes.get(world).ui.bg; }

  function bgAt(world, f) {
    var b = bgStops(world);
    return f < 0.55 ? mix(b[0], b[1], f / 0.55) : mix(b[1], b[2], (f - 0.55) / 0.45);
  }

  // цвета трёх планов: смешиваем фон в точке плана с оттенком так, чтобы разница яркости = цели (8-15 %)
  function layerColors(world) {
    var p = PAL[world] || PAL[0], fr = [0.6, 0.72, 0.84], out = [];
    for (var i = 0; i < 3; i++) {
      var bg = bgAt(world, fr[i]), d = Math.abs(lum(p.tint) - lum(bg)) || 1;
      var k = Math.min(0.85, TARGET[i] * 255 / d);
      out.push(mix(bg, p.tint, k));
    }
    return out;
  }

  // ---------- гряды ----------
  function ridgePts(w, base, amp, step, rnd, sharp) {
    var pts = [], x = -step * 0.6, up = rnd() < 0.5;
    while (x < w + step) {
      var hgt = sharp ? (up ? 0.6 + 0.4 * rnd() : 0.05 + 0.15 * rnd()) : 0.25 + 0.75 * rnd();
      pts.push({ x: x, y: base - amp * hgt });
      x += step * (0.7 + 0.6 * rnd());
      up = !up;
    }
    return pts;
  }

  // гряда из граней: склон, поднимающийся вправо, смотрит вверх-влево (освещён), спадающий - в тени
  function facetRidge(ctx, pts, bottom, col, lite, dark, k) {
    var i;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(pts[0].x, bottom);
    for (i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[pts.length - 1].x, bottom); ctx.closePath(); ctx.fill();
    for (i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], rising = b.y < a.y;
      var topY = Math.min(a.y, b.y), fade = topY + (bottom - topY) * 0.55;
      var gr = ctx.createLinearGradient(0, topY, 0, fade), c0 = rising ? rgba(lite, 0.24 * k) : rgba(dark, 0.3 * k);
      gr.addColorStop(0, c0); gr.addColorStop(1, rising ? rgba(lite, 0) : rgba(dark, 0));
      ctx.fillStyle = gr;
      ctx.beginPath();
      var span = Math.abs(b.x - a.x);
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineTo(rising ? a.x + span * 0.35 : b.x - span * 0.35, fade); ctx.closePath();
      ctx.fill();
    }
  }

  function dunesRidge(ctx, pts, bottom, col, lite, dark) {
    var i;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(pts[0].x, bottom); ctx.lineTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) {
      var m = { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2 };
      ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, m.x, m.y);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.lineTo(pts[pts.length - 1].x, bottom); ctx.closePath(); ctx.fill();
    // тень с подветренной (правой) стороны каждого бархана и светлая кромка
    for (i = 1; i < pts.length - 1; i++) {
      var p = pts[i];
      if (p.y > pts[i - 1].y || p.y > pts[i + 1].y) continue;
      // серп тени вдоль правой половины гребня (кривая как у самого гребня), сужается к обоим концам
      var A = { x: (pts[i - 1].x + p.x) / 2, y: (pts[i - 1].y + p.y) / 2 }, B = { x: (p.x + pts[i + 1].x) / 2, y: (p.y + pts[i + 1].y) / 2 };
      var apex = { x: 0.25 * A.x + 0.5 * p.x + 0.25 * B.x, y: 0.25 * A.y + 0.5 * p.y + 0.25 * B.y };
      var depth = Math.min(26, (B.x - apex.x) * 0.22 + 6);
      ctx.fillStyle = rgba(dark, 0.16);
      ctx.beginPath(); ctx.moveTo(apex.x, apex.y);
      ctx.quadraticCurveTo((p.x + B.x) / 2, (p.y + B.y) / 2, B.x, B.y);
      ctx.quadraticCurveTo((apex.x + B.x) / 2 - 4, (apex.y + B.y) / 2 + depth, apex.x, apex.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = rgba(lite, 0.35); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (i = 1; i < pts.length; i++) {
      var q = { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2 };
      ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, q.x, q.y);
    }
    ctx.stroke();
  }

  function snowCaps(ctx, pts, lite) {
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i];
      if (p.y > pts[i - 1].y || p.y > pts[i + 1].y) continue;
      var a = pts[i - 1], b = pts[i + 1];
      var ax = p.x + (a.x - p.x) * 0.3, ay = p.y + (a.y - p.y) * 0.3;
      var bx = p.x + (b.x - p.x) * 0.3, by = p.y + (b.y - p.y) * 0.3;
      ctx.fillStyle = rgba(lite, 0.55);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ax, ay); ctx.lineTo(p.x - (p.x - ax) * 0.2, ay + 6);
      ctx.lineTo(p.x + 2, by + 8); ctx.lineTo(bx, by); ctx.closePath(); ctx.fill();
    }
  }

  function mushroom(ctx, x, y, s, col, lite, dark) {
    var sw = s * 0.24, sh = s * 0.95, cw = s * 0.62, ch = s * 0.7;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x - sw / 2, y); ctx.lineTo(x - sw * 0.35, y - sh); ctx.lineTo(x + sw * 0.35, y - sh); ctx.lineTo(x + sw / 2, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(dark, 0.25);
    ctx.beginPath(); ctx.moveTo(x + sw * 0.1, y); ctx.lineTo(x + sw * 0.1, y - sh); ctx.lineTo(x + sw * 0.35, y - sh); ctx.lineTo(x + sw / 2, y); ctx.closePath(); ctx.fill();
    var cy = y - sh;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x - cw, cy + 2); ctx.quadraticCurveTo(x - cw * 0.9, cy - ch * 1.25, x, cy - ch); ctx.quadraticCurveTo(x + cw * 0.9, cy - ch * 1.25, x + cw, cy + 2);
    ctx.quadraticCurveTo(x, cy + ch * 0.28, x - cw, cy + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(lite, 0.2);
    ctx.beginPath(); ctx.moveTo(x - cw, cy + 2); ctx.quadraticCurveTo(x - cw * 0.9, cy - ch * 1.25, x, cy - ch); ctx.lineTo(x - cw * 0.2, cy + ch * 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(dark, 0.22);
    ctx.beginPath(); ctx.moveTo(x + cw, cy + 2); ctx.quadraticCurveTo(x + cw * 0.9, cy - ch * 1.25, x, cy - ch); ctx.lineTo(x + cw * 0.3, cy + ch * 0.05); ctx.closePath(); ctx.fill();
  }

  // облако: один контур (одна заливка), всё обходится по часовой стрелке (nonzero без дыр):
  // плоское скруглённое основание и три пышные дуги сверху
  function cloudPath(ctx, x, y, cw) {
    var r = cw * 0.17, bumps = [[0.3, 1.9, 1.25], [0.55, 2.45, 1.6], [0.78, 1.8, 1.1]], i;
    ctx.moveTo(x + r, y - 2 * r);
    ctx.lineTo(x + cw - r, y - 2 * r);
    ctx.arc(x + cw - r, y - r, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.lineTo(x + r, y);
    ctx.arc(x + r, y - r, r, Math.PI / 2, Math.PI * 1.5, false);
    ctx.closePath();
    for (i = 0; i < bumps.length; i++) {
      var cx = x + cw * bumps[i][0], cy = y - r * bumps[i][1], rr = r * bumps[i][2];
      ctx.moveTo(cx + rr, cy); ctx.arc(cx, cy, rr, 0, 6.2832, false); ctx.closePath();
    }
  }

  // облачное море: пухлые округлые клубы разного размера одним контуром (всё по часовой), уходят за оба края экрана;
  // подсветка - мягкие пятна только на верхушках клубов, внутри контура
  function cloudSea(ctx, w, base, rMin, rMax, bottom, col, lite, rnd) {
    var bumps = [], x = -rMax, i;
    while (x < w + rMax * 1.5) {
      var r = rMin + (rMax - rMin) * rnd();
      bumps.push({ x: x, r: r });
      x += r * (0.7 + 0.5 * rnd());
    }
    ctx.save();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.rect(-10, base, w + 20, bottom - base + 10);
    for (i = 0; i < bumps.length; i++) { ctx.moveTo(bumps[i].x + bumps[i].r, base); ctx.arc(bumps[i].x, base, bumps[i].r, 0, 6.2832, false); ctx.closePath(); }
    ctx.fill();
    ctx.clip();
    for (i = 0; i < bumps.length; i++) {
      var b = bumps[i], gx = b.x - b.r * 0.2, gy = base - b.r * 0.8, gr = b.r * 0.75;
      var g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, rgba(lite, 0.3)); g.addColorStop(1, rgba(lite, 0));
      ctx.fillStyle = g; ctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }
    ctx.restore();
  }

  function crater(ctx, x, y, rx, col, lite, dark) {
    var ry = rx * 0.38;
    ctx.fillStyle = rgba(dark, 0.3);
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(x + rx * 0.1, y + ry * 0.15, rx * 0.82, ry * 0.7, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = rgba(lite, 0.35); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI * 1.0, Math.PI * 1.55); ctx.stroke();
  }

  function star4(ctx, x, y, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.25, y - r * 0.25); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.25, y + r * 0.25);
    ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.25, y + r * 0.25); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.25, y - r * 0.25);
    ctx.closePath(); ctx.fill();
  }

  // ---------- бумажные островки ----------
  function islet(ctx, world, x, y, size, rot, bgCol, far) {
    var p = PAL[world] || PAL[0], th = FW.Themes.get(world);
    var a = size / 2, b = a * 0.5, t = size * 0.13, hh = size * 0.5;
    var fm = far ? 0.45 : 1;
    var top = mix(bgCol, th.paper, 0.55 * fm), left = mix(bgCol, mix(th.paperThick, p.lite, 0.1), fm), right = mix(bgCol, mix(th.paperThick, p.dark, 0.35), fm);
    var under = mix(th.island.tones[1], bgCol, far ? 0.6 : 0.15), underR = mix(th.island.tones[3], bgCol, far ? 0.6 : 0.2);
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    // клин снизу
    ctx.fillStyle = under;
    ctx.beginPath(); ctx.moveTo(-a, t); ctx.lineTo(0, b + t); ctx.lineTo(0, b + t + hh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = underR;
    ctx.beginPath(); ctx.moveTo(0, b + t); ctx.lineTo(a, t); ctx.lineTo(0, b + t + hh); ctx.closePath(); ctx.fill();
    // торец бумаги
    ctx.fillStyle = left;
    ctx.beginPath(); ctx.moveTo(-a, 0); ctx.lineTo(0, b); ctx.lineTo(0, b + t); ctx.lineTo(-a, t); ctx.closePath(); ctx.fill();
    ctx.fillStyle = right;
    ctx.beginPath(); ctx.moveTo(0, b); ctx.lineTo(a, 0); ctx.lineTo(a, t); ctx.lineTo(0, b + t); ctx.closePath(); ctx.fill();
    // верх
    ctx.fillStyle = top;
    ctx.beginPath(); ctx.moveTo(-a, 0); ctx.lineTo(0, -b); ctx.lineTo(a, 0); ctx.lineTo(0, b); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(p.dark, 0.1);
    ctx.beginPath(); ctx.moveTo(0, -b); ctx.lineTo(a, 0); ctx.lineTo(0, b); ctx.closePath(); ctx.fill();
    // маленький предмет темы
    var k = size * 0.3, dc = th.decor[0].c, s = KINDS[world];
    if (s === 'hills') { // ёлочка-деревце
      ctx.fillStyle = dc[0]; ctx.fillRect(-k * 0.06, -k * 0.2, k * 0.12, k * 0.3);
      ctx.fillStyle = dc[1]; ctx.beginPath(); ctx.moveTo(-k * 0.38, -k * 0.15); ctx.lineTo(0, -k * 1.05); ctx.lineTo(k * 0.38, -k * 0.15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = dc[2]; ctx.beginPath(); ctx.moveTo(-k * 0.38, -k * 0.15); ctx.lineTo(0, -k * 1.05); ctx.lineTo(0, -k * 0.15); ctx.closePath(); ctx.fill();
    } else if (s === 'dunes') { // кактус
      ctx.fillStyle = dc[0]; ctx.fillRect(-k * 0.1, -k * 0.85, k * 0.2, k * 0.9);
      ctx.fillRect(-k * 0.3, -k * 0.55, k * 0.2, k * 0.12); ctx.fillRect(-k * 0.3, -k * 0.7, k * 0.1, k * 0.2);
      ctx.fillRect(k * 0.1, -k * 0.45, k * 0.2, k * 0.12); ctx.fillRect(k * 0.2, -k * 0.6, k * 0.1, k * 0.2);
      ctx.fillStyle = dc[1]; ctx.fillRect(-k * 0.1, -k * 0.85, k * 0.07, k * 0.9);
    } else if (s === 'peaks') { // кристалл льда
      ctx.fillStyle = '#9fdcf5'; ctx.beginPath(); ctx.moveTo(-k * 0.22, 0); ctx.lineTo(0, -k * 1.0); ctx.lineTo(k * 0.22, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8f8ff'; ctx.beginPath(); ctx.moveTo(-k * 0.22, 0); ctx.lineTo(0, -k * 1.0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    } else if (s === 'mushrooms') { mushroom(ctx, 0, 0, k * 1.1, '#6a4fb8', '#cbb8ff', '#2a1a60');
    } else if (s === 'clouds') { // пышное облачко
      ctx.fillStyle = far ? mix(top, '#ffffff', 0.6) : '#ffffff';
      ctx.beginPath(); cloudPath(ctx, -k * 0.6, 0, k * 1.2); ctx.fill();
    } else if (s === 'castle') { towerSil(ctx, 0, k * 0.1, k * 0.8, far ? mix(top, '#7a4a5e', 0.4) : '#8f7f6a', '#ffe2b8', '#43243a');
    } else if (s === 'city') { ctx.fillStyle = dc[0]; ctx.fillRect(-k * 0.05, -k * 0.7, k * 0.1, k * 0.7); ctx.fillStyle = '#ff7a3c'; ctx.beginPath(); ctx.ellipse(0, -k * 0.8, k * 0.2, k * 0.26, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.ellipse(-k * 0.05, -k * 0.84, k * 0.08, k * 0.14, 0, 0, 6.2832); ctx.fill();
    } else if (s === 'reef') { // веточка коралла
      ctx.strokeStyle = dc[0]; ctx.lineWidth = k * 0.16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -k * 0.6); ctx.moveTo(0, -k * 0.3); ctx.lineTo(-k * 0.28, -k * 0.65); ctx.moveTo(0, -k * 0.4); ctx.lineTo(k * 0.28, -k * 0.8); ctx.stroke();
    } else if (s === 'volcano') { // маленький вулкан с огоньком
      ctx.fillStyle = '#4a3a46'; ctx.beginPath(); ctx.moveTo(-k * 0.5, 0); ctx.lineTo(-k * 0.14, -k * 0.7); ctx.lineTo(k * 0.14, -k * 0.7); ctx.lineTo(k * 0.5, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.ellipse(0, -k * 0.7, k * 0.16, k * 0.06, 0, 0, 6.2832); ctx.fill();
    } else if (s === 'sakura') { // деревце сакуры
      ctx.fillStyle = '#7a4b3a'; ctx.fillRect(-k * 0.05, -k * 0.5, k * 0.1, k * 0.55);
      ctx.fillStyle = far ? mix(top, '#ffc6da', 0.6) : '#ff9fc0'; ctx.beginPath(); ctx.arc(-k * 0.2, -k * 0.6, k * 0.28, 0, 6.2832); ctx.arc(k * 0.2, -k * 0.6, k * 0.26, 0, 6.2832); ctx.arc(0, -k * 0.85, k * 0.3, 0, 6.2832); ctx.fill();
    } else if (s === 'candy') { // леденец
      ctx.strokeStyle = '#fff6e8'; ctx.lineWidth = k * 0.1; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -k * 0.6); ctx.stroke();
      ctx.fillStyle = '#ff5d8f'; ctx.beginPath(); ctx.arc(0, -k * 0.8, k * 0.34, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = k * 0.1; ctx.beginPath(); ctx.arc(0, -k * 0.8, k * 0.18, 0.4, 5.4); ctx.stroke();
    } else { crater(ctx, 0, -k * 0.1, k * 0.45, '#5a6372', '#cfe8f4', '#0f1830'); star4(ctx, k * 0.5, -k * 0.9, k * 0.18, '#fff6c4'); }
    ctx.restore();
  }

  // силуэт башни: ствол, зубцы, конус крыши, окошко (col - цвет силуэта)
  function towerSil(ctx, x, y, s, col, lite, dark) {
    var w = s * 0.34;
    ctx.fillStyle = col;
    ctx.fillRect(x - w / 2, y - s, w, s);
    for (var i = 0; i < 3; i++) ctx.fillRect(x - w / 2 + i * w * 0.4, y - s - s * 0.08, w * 0.2, s * 0.09);
    ctx.beginPath(); ctx.moveTo(x - w * 0.62, y - s); ctx.lineTo(x, y - s * 1.45); ctx.lineTo(x + w * 0.62, y - s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba(dark, 0.18); ctx.fillRect(x, y - s, w / 2, s);
    ctx.fillStyle = rgba(lite, 0.7); ctx.fillRect(x - w * 0.08, y - s * 0.66, w * 0.16, s * 0.18);
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, s * 0.03); ctx.beginPath(); ctx.moveTo(x, y - s * 1.45); ctx.lineTo(x, y - s * 1.75); ctx.stroke();
    ctx.fillStyle = '#d9503c'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.75); ctx.lineTo(x + s * 0.24, y - s * 1.67); ctx.lineTo(x, y - s * 1.58); ctx.closePath(); ctx.fill();
  }
  // силуэт крыш города: дома с двускатными крышами и тёплыми окошками, сверху гирлянда фонариков
  function roofsRow(ctx, w, base, hMax, col, lite, dark, rnd, lit, bot) {
    var x = -10, bw, bh;
    while (x < w + 10) {
      bw = hMax * (0.35 + rnd() * 0.4); bh = hMax * (0.45 + rnd() * 0.55);
      ctx.fillStyle = col; ctx.fillRect(x, base - bh, bw, bot);
      ctx.beginPath(); ctx.moveTo(x - bw * 0.06, base - bh); ctx.lineTo(x + bw / 2, base - bh - bw * 0.42); ctx.lineTo(x + bw * 1.06, base - bh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba(dark, 0.2); ctx.beginPath(); ctx.moveTo(x + bw / 2, base - bh - bw * 0.42); ctx.lineTo(x + bw * 1.06, base - bh); ctx.lineTo(x + bw / 2, base - bh); ctx.closePath(); ctx.fill();
      if (lit) for (var j = 0; j < 3; j++) if (rnd() < 0.6) { ctx.fillStyle = rgba(lite, 0.55 + rnd() * 0.3); ctx.fillRect(x + bw * (0.2 + 0.3 * (j % 2)), base - bh + hMax * (0.12 + 0.2 * Math.floor(j / 2)), bw * 0.16, bw * 0.2); }
      x += bw * (0.72 + rnd() * 0.26); // шаг меньше ширины: дома перекрываются, швов нет
    }
  }
  function lanternString(ctx, w, y0, sag, n, lite, rnd) {
    ctx.strokeStyle = 'rgba(40,20,50,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-5, y0); ctx.quadraticCurveTo(w / 2, y0 + sag * 2, w + 5, y0 + sag * 0.2); ctx.stroke();
    for (var i = 1; i < n; i++) {
      var t = i / n, px = -5 + (w + 10) * t, py = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * (y0 + sag * 2) + t * t * (y0 + sag * 0.2);
      var gl = ctx.createRadialGradient(px, py + 7, 1, px, py + 7, 14);
      gl.addColorStop(0, rgba(lite, 0.5)); gl.addColorStop(1, rgba(lite, 0));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(px, py + 7, 14, 0, 6.2832); ctx.fill();
      ctx.fillStyle = i % 2 ? '#ff7a3c' : '#ffcf5a'; ctx.beginPath(); ctx.ellipse(px, py + 7, 4.2, 5.4, 0, 0, 6.2832); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(px - 1.2, py + 5.6, 1.3, 2, 0, 0, 6.2832); ctx.fill();
    }
  }

  // ---------- основной рисунок ----------
  // ctx в CSS-пикселях; рисует фон и пейзаж мира на w x h
  function draw(ctx, world, w, h) {
    var th = FW.Themes.get(world), b = th.ui.bg, kind = KINDS[world] || KINDS[0], p = PAL[world] || PAL[0];
    var rnd = rng(1000 + world * 97 + Math.round(w) * 3 + Math.round(h)), i, j;
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, b[0]); g.addColorStop(0.55, b[1]); g.addColorStop(1, b[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var rg = ctx.createRadialGradient(w * 0.5, h * 0.25, 0, w * 0.5, h * 0.25, Math.max(w, h) * 0.7);
    rg.addColorStop(0, rgba(p.lite, 0.18)); rg.addColorStop(1, rgba(p.lite, 0));
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);

    if (kind === 'castle') { // низкое закатное солнце
      var sg = ctx.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.3, h * 0.2);
      sg.addColorStop(0, 'rgba(255,240,190,0.95)'); sg.addColorStop(0.35, 'rgba(255,214,140,0.55)'); sg.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(w * 0.7, h * 0.3, h * 0.2, 0, 6.2832); ctx.fill();
    }
    if (kind === 'moon' || kind === 'city') { // звёзды
      for (i = 0; i < 46; i++) {
        var sx = rnd() * w, sy = rnd() * h * 0.62, sr = 0.6 + rnd() * 1.3;
        ctx.fillStyle = rgba(rnd() < 0.3 ? '#9ff5ea' : '#ffffff', 0.35 + rnd() * 0.5);
        ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.2832); ctx.fill();
      }
      for (i = 0; i < 5; i++) star4(ctx, rnd() * w, rnd() * h * 0.45, 3 + rnd() * 3, 'rgba(255,246,196,0.8)');
    }

    if (kind === 'reef') { // косые лучи света сквозь воду
      for (i = 0; i < 5; i++) {
        var rx0 = w * (0.1 + i * 0.22 + rnd() * 0.05), rw = w * 0.06;
        var rgd = ctx.createLinearGradient(0, 0, 0, h * 0.7); rgd.addColorStop(0, 'rgba(220,255,250,0.22)'); rgd.addColorStop(1, 'rgba(220,255,250,0)');
        ctx.fillStyle = rgd; ctx.beginPath(); ctx.moveTo(rx0, 0); ctx.lineTo(rx0 + rw, 0); ctx.lineTo(rx0 + rw * 2.2 - w * 0.12, h * 0.7); ctx.lineTo(rx0 - w * 0.12, h * 0.7); ctx.closePath(); ctx.fill();
      }
    }
    if (kind === 'sakura' || kind === 'candy') { // бледное солнце
      var sg2 = ctx.createRadialGradient(w * 0.72, h * 0.2, 0, w * 0.72, h * 0.2, h * 0.16);
      sg2.addColorStop(0, 'rgba(255,255,250,0.9)'); sg2.addColorStop(0.5, 'rgba(255,250,240,0.35)'); sg2.addColorStop(1, 'rgba(255,250,240,0)');
      ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(w * 0.72, h * 0.2, h * 0.16, 0, 6.2832); ctx.fill();
    }
    var cols = layerColors(world), base = [h * 0.6, h * 0.72, h * 0.84];
    var amp = [h * 0.14, h * 0.13, h * 0.12], unit = Math.max(w, h * 0.55);
    for (i = 0; i < 3; i++) {
      var col = cols[i], step = unit / (kind === 'peaks' ? 3.4 - i * 0.2 : 5 - i * 0.4), pts;
      if (kind === 'hills') {
        pts = ridgePts(w, base[i], amp[i], step, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 1);
      } else if (kind === 'dunes') {
        pts = ridgePts(w, base[i], amp[i] * 0.9, step * 1.5, rnd, false);
        dunesRidge(ctx, pts, h, col, p.lite, p.dark);
      } else if (kind === 'peaks') {
        pts = ridgePts(w, base[i], amp[i] * 1.5, step, rnd, true);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 1.6);
        snowCaps(ctx, pts, p.lite);
      } else if (kind === 'mushrooms') {
        pts = ridgePts(w, base[i] + amp[i] * 0.4, amp[i] * 0.3, step, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 0.8);
        var cnt = 6 - i, sz = h * (0.1 + i * 0.035);
        for (j = 0; j < cnt; j++) {
          var mx = (j + 0.2 + rnd() * 0.6) * w / cnt, my = base[i] + amp[i] * 0.4 + sz * 0.2;
          mushroom(ctx, mx, my, sz * (0.8 + rnd() * 0.7), col, p.lite, p.dark);
        }
      } else if (kind === 'castle') { // холмы с башнями и знамёнами
        pts = ridgePts(w, base[i], amp[i] * 0.8, step * 1.2, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 0.9);
        var nt = 2 + (i === 0 ? 1 : 0);
        for (j = 0; j < nt; j++) towerSil(ctx, (j + 0.25 + rnd() * 0.5) * w / nt, base[i] + amp[i] * 0.2, h * (0.095 + (2 - i) * 0.035), mix(col, p.dark, 0.3), p.lite, p.dark);
      } else if (kind === 'city') { // крыши вечернего города
        roofsRow(ctx, w, base[i] + h * 0.05, h * (0.06 + (2 - i) * 0.025), mix(col, '#7077d8', 0.12), p.lite, p.dark, rnd, true, h);
        var hz = ctx.createLinearGradient(0, base[i] - h * 0.02, 0, h); // дымка у земли: плавно, без ступеней
        hz.addColorStop(0, 'rgba(140,140,240,0)'); hz.addColorStop(0.3, 'rgba(140,140,240,0.2)'); hz.addColorStop(1, 'rgba(60,60,140,0)');
        ctx.fillStyle = hz; ctx.fillRect(0, base[i] - h * 0.02, w, h);
      } else if (kind === 'clouds') {
        var cr = h * (0.05 + i * 0.012);
        cloudSea(ctx, w, base[i] + cr * 0.4, cr * 0.7, cr * 1.5, h, col, p.lite, rnd);
      } else if (kind === 'reef') { // скалистое дно с водорослями
        pts = ridgePts(w, base[i] + amp[i] * 0.3, amp[i] * 0.6, step * 1.2, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 0.9);
        ctx.strokeStyle = mix(col, p.lite, 0.14); ctx.lineCap = 'round'; ctx.lineWidth = Math.max(3, h * (0.008 + i * 0.002));
        for (j = 0; j < 5 + i; j++) {
          var kx = (j + 0.3 + rnd() * 0.4) * w / (5 + i), ky = base[i] + amp[i] * 0.45, kh = h * (0.1 + rnd() * 0.08), sw = (rnd() - 0.5) * h * 0.04;
          ctx.beginPath(); ctx.moveTo(kx, ky); ctx.bezierCurveTo(kx + sw, ky - kh * 0.35, kx - sw, ky - kh * 0.7, kx + sw * 0.5, ky - kh); ctx.stroke();
        }
      } else if (kind === 'volcano') { // зубчатые хребты, главный вулкан на первом плане
        pts = ridgePts(w, base[i], amp[i] * 1.2, step, rnd, true);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 1.4);
        if (i === 0) {
          var vx0 = w * 0.3, vb = base[0] + amp[0] * 0.4, vh = h * 0.2, vw = h * 0.3;
          ctx.fillStyle = mix(col, p.dark, 0.25); ctx.beginPath(); ctx.moveTo(vx0 - vw, vb + 6); ctx.lineTo(vx0 - vw * 0.16, vb - vh); ctx.lineTo(vx0 + vw * 0.16, vb - vh); ctx.lineTo(vx0 + vw, vb + 6); ctx.closePath(); ctx.fill();
          ctx.fillStyle = mix(col, p.lite, 0.1); ctx.beginPath(); ctx.moveTo(vx0 - vw, vb + 6); ctx.lineTo(vx0 - vw * 0.16, vb - vh); ctx.lineTo(vx0, vb - vh); ctx.lineTo(vx0 - vw * 0.3, vb + 6); ctx.closePath(); ctx.fill();
          var vg = ctx.createRadialGradient(vx0, vb - vh, 0, vx0, vb - vh, h * 0.16); vg.addColorStop(0, 'rgba(255,170,70,0.85)'); vg.addColorStop(1, 'rgba(255,90,30,0)');
          ctx.fillStyle = vg; ctx.beginPath(); ctx.arc(vx0, vb - vh, h * 0.16, 0, 6.2832); ctx.fill();
          ctx.strokeStyle = '#ff9a3a'; ctx.lineWidth = Math.max(2, h * 0.006); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(vx0 - vw * 0.05, vb - vh + 2); ctx.quadraticCurveTo(vx0 - vw * 0.2, vb - vh * 0.5, vx0 - vw * 0.12, vb - vh * 0.1); ctx.moveTo(vx0 + vw * 0.05, vb - vh + 2); ctx.quadraticCurveTo(vx0 + vw * 0.14, vb - vh * 0.6, vx0 + vw * 0.28, vb - vh * 0.25); ctx.stroke();
        }
      } else if (kind === 'sakura') { // мягкие холмы с цветущими деревьями
        pts = ridgePts(w, base[i], amp[i] * 0.7, step * 1.3, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 0.8);
        for (j = 0; j < 3 + i; j++) {
          var tx = (j + 0.2 + rnd() * 0.6) * w / (3 + i), ty = base[i] + amp[i] * 0.3, tr = h * (0.035 + (2 - i) * 0.012);
          ctx.strokeStyle = mix(col, p.dark, 0.5); ctx.lineWidth = tr * 0.35; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tx, ty + tr); ctx.lineTo(tx, ty - tr * 0.4); ctx.stroke();
          ctx.fillStyle = mix(col, p.lite, 0.12); ctx.beginPath(); ctx.arc(tx - tr * 0.6, ty - tr * 0.5, tr * 0.8, 0, 6.2832); ctx.arc(tx + tr * 0.6, ty - tr * 0.5, tr * 0.8, 0, 6.2832); ctx.arc(tx, ty - tr * 1.1, tr * 0.95, 0, 6.2832); ctx.fill();
        }
      } else if (kind === 'candy') { // сладкие холмы с леденцами
        pts = ridgePts(w, base[i], amp[i] * 0.8, step * 1.5, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 0.7);
        for (j = 0; j < 3 + i; j++) {
          var lx = (j + 0.25 + rnd() * 0.5) * w / (3 + i), ly = base[i] + amp[i] * 0.2, lr = h * (0.03 + (2 - i) * 0.01);
          ctx.strokeStyle = mix(col, '#ffffff', 0.5); ctx.lineWidth = lr * 0.18; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(lx, ly + lr); ctx.lineTo(lx, ly - lr * 1.2); ctx.stroke();
          ctx.fillStyle = mix(col, p.lite, 0.18); ctx.beginPath(); ctx.arc(lx, ly - lr * 1.8, lr, 0, 6.2832); ctx.fill();
          ctx.strokeStyle = mix(col, '#ffffff', 0.45); ctx.lineWidth = lr * 0.22; ctx.beginPath(); ctx.arc(lx, ly - lr * 1.8, lr * 0.55, 0.4, 5.4); ctx.stroke();
        }
      } else {
        pts = ridgePts(w, base[i], amp[i] * 0.7, step * 1.3, rnd, false);
        facetRidge(ctx, pts, h, col, p.lite, p.dark, 0.9);
        var nc = 2 + i;
        for (j = 0; j < nc; j++) crater(ctx, (j + 0.3 + rnd() * 0.5) * w / nc, base[i] + (h - base[i]) * (0.25 + rnd() * 0.5), w * (0.04 + i * 0.015 + rnd() * 0.03), col, p.lite, p.dark);
      }
    }

    if (kind === 'reef') { // пузырьки
      for (i = 0; i < 18; i++) { var bx = rnd() * w, by = rnd() * h * 0.85, br = 2 + rnd() * 5; ctx.strokeStyle = 'rgba(220,250,255,' + (0.25 + rnd() * 0.3) + ')'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(bx, by, br, 0, 6.2832); ctx.stroke(); }
    }
    if (kind === 'volcano') { // искры над кратером и дымка
      for (i = 0; i < 30; i++) { var ex = rnd() * w, ey = rnd() * h * 0.7, er = 0.8 + rnd() * 1.6; ctx.fillStyle = 'rgba(255,' + Math.round(150 + rnd() * 80) + ',70,' + (0.35 + rnd() * 0.5) + ')'; ctx.beginPath(); ctx.arc(ex, ey, er, 0, 6.2832); ctx.fill(); }
      var sm = ctx.createLinearGradient(0, h * 0.3, 0, h); sm.addColorStop(0, 'rgba(255,120,60,0)'); sm.addColorStop(1, 'rgba(255,90,40,0.14)'); ctx.fillStyle = sm; ctx.fillRect(0, h * 0.3, w, h * 0.7);
    }
    if (kind === 'sakura') { // летящие лепестки
      for (i = 0; i < 26; i++) { ctx.fillStyle = 'rgba(255,' + Math.round(180 + rnd() * 50) + ',210,' + (0.5 + rnd() * 0.4) + ')'; ctx.beginPath(); ctx.ellipse(rnd() * w, rnd() * h * 0.9, 3 + rnd() * 3, 1.6 + rnd() * 1.4, rnd() * 3, 0, 6.2832); ctx.fill(); }
    }
    if (kind === 'candy') { // сахарная пудра и конфетти
      var cc = ['#ff5d8f', '#4fc3f7', '#ffd23f', '#7bd88f', '#ffffff'];
      for (i = 0; i < 26; i++) { ctx.strokeStyle = cc[i % 5]; ctx.globalAlpha = 0.45 + rnd() * 0.35; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; var qx2 = rnd() * w, qy2 = rnd() * h * 0.8, qa = rnd() * 3; ctx.beginPath(); ctx.moveTo(qx2, qy2); ctx.lineTo(qx2 + Math.cos(qa) * 6, qy2 + Math.sin(qa) * 6); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (kind === 'city' && garland) lanternString(ctx, w, h * 0.1, h * 0.05, 9, p.lite, rnd);
    if (kind === 'city') { // канал внизу: глубокая синяя вода и мягкие короткие горизонтальные блики
      var cy0 = h * 0.88, cg = ctx.createLinearGradient(0, cy0 - h * 0.04, 0, h);
      cg.addColorStop(0, 'rgba(42,43,99,0)'); cg.addColorStop(0.3, 'rgba(42,43,99,0.9)'); cg.addColorStop(1, '#1c1d45');
      ctx.fillStyle = cg; ctx.fillRect(0, cy0 - h * 0.04, w, h);
      for (i = 0; i < 26; i++) {
        var gx = rnd() * w, gy = cy0 + h * 0.01 + rnd() * (h - cy0 - h * 0.02), gw = 10 + rnd() * 22;
        var gg = ctx.createLinearGradient(gx - gw, 0, gx + gw, 0);
        gg.addColorStop(0, 'rgba(255,217,138,0)'); gg.addColorStop(0.5, 'rgba(255,217,138,0.28)'); gg.addColorStop(1, 'rgba(255,217,138,0)');
        ctx.fillStyle = gg; ctx.fillRect(gx - gw, gy, gw * 2, 1.6);
      }
    }
    if (kind === 'clouds') { // пара лёгких облаков в небе: один контур, одна заливка
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); cloudPath(ctx, w * 0.22, h * 0.13, h * 0.17); cloudPath(ctx, w * 0.62, h * 0.22, h * 0.13); ctx.fill();
    }
    // 4 бумажных островка по краям: целиком в кадре; верхние (дальние) мельче и бледнее
    var sz2 = Math.max(44, Math.min(110, Math.min(w, h) * 0.2));
    var spots = [ // x-сторона (0 слева, 1 справа), y, масштаб, поворот, далёкий
      [0, 0.2, 0.62, -0.06, true], [1, 0.3, 0.6, 0.07, true], [0, 0.64, 0.75, 0.05, false], [1, 0.8, 1.0, -0.05, false]
    ];
    for (i = 0; i < spots.length; i++) {
      var sp = spots[i], isz = sz2 * sp[2], ix = sp[0] ? w - isz * 0.56 : isz * 0.56;
      islet(ctx, world, ix, sp[1] * h, isz, sp[3], bgAt(world, sp[1]), sp[4]);
    }
  }

  // ---------- холст страницы ----------
  var cv = null, curWorld = -1, curW = 0, curH = 0, curDpr = 0;

  function paint(force) {
    if (!cv) return;
    var w = Math.max(100, window.innerWidth || 360), h = Math.max(100, window.innerHeight || 640);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!force && w === curW && h === curH && dpr === curDpr && cv.getAttribute('data-world') === String(curWorld)) return;
    curW = w; curH = h; curDpr = dpr;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, curWorld < 0 ? 0 : curWorld, w, h);
    cv.setAttribute('data-world', String(curWorld));
  }

  function init(canvas) {
    cv = canvas || document.getElementById('bgCanvas');
    if (!cv) return;
    window.addEventListener('resize', function () { paint(false); });
    window.addEventListener('orientationchange', function () { paint(false); });
    paint(true);
  }

  var garland = true; // гирлянду города можно отключить на экране гардероба (не рисуется за героем)
  function setGarland(on) { on = !!on; if (on === garland) return; garland = on; if (curWorld === 7) paint(true); }
  function setWorld(w) {
    w = Math.max(0, Math.min(KINDS.length - 1, w | 0));
    if (w === curWorld) return;
    curWorld = w;
    paint(false);
  }

  FW.Scenery = {
    init: init, setWorld: setWorld, setGarland: setGarland, draw: draw, layerColors: layerColors, bgAt: bgAt, lum: lum, islet: islet,
    mix: mix, cloudPath: cloudPath, kinds: KINDS, getWorld: function () { return curWorld; }
  };
})(window.FW = window.FW || {});
