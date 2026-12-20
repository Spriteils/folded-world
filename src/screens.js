// screens.js - экраны «Наряды», «Редактор» и «Уровень от друга». Рисование и ввод; вся логика проверки - в editor.js.
// Данные из ссылок и хранилища попадают на экран только через textContent и canvas, никогда через innerHTML.
(function (FW) {
  'use strict';

  var UI = null, h = {};
  var E = FW.Editor, M = 30; // M - поле вокруг доски в редакторе: там кружки линий сгиба
  function $(id) { return document.getElementById(id); }
  function t(k, p) { return FW.I18n.t(k, p); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function worldCount() { return FW.LevelManager.worldCount(); }

  // ---------- рисование клеток: через Renderer.drawTile, если он есть, иначе простой запасной вариант ----------
  function rr(ctx, x, y, w, hh, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + hh - r); ctx.quadraticCurveTo(x + w, y + hh, x + w - r, y + hh);
    ctx.lineTo(x + r, y + hh); ctx.quadraticCurveTo(x, y + hh, x, y + hh - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function star(ctx, cx, cy, r, fill, stroke) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r;
      ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = 1.5; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function fallbackTile(ctx, sym, x, y, s, world) {
    var th = FW.Themes.get(world || 0), paper = th.paper || '#fff3d6', edge = th.paperThick || '#b98a4a';
    var cx = x + s / 2, cy = y + s / 2;
    ctx.save();
    if (sym === 'pin') {
      ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.arc(x + s * 0.74, y + s * 0.26, s * 0.14, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#e0344f'; ctx.beginPath(); ctx.arc(x + s * 0.74, y + s * 0.26, s * 0.08, 0, 6.2832); ctx.fill();
      ctx.restore(); return;
    }
    var cell = FW.Board.parseMap([sym]).cells[0], ty = cell.type;
    rr(ctx, x + 1, y + 1, s - 2, s - 2, s * 0.14);
    ctx.fillStyle = ty === 'obstacle' ? '#8a8f98' : ty === 'water' ? '#5bb2e8' : ty === 'empty' ? 'rgba(255,255,255,0.4)' : paper;
    ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = ty === 'empty' ? 'rgba(90,60,20,0.25)' : edge; ctx.stroke();
    ctx.lineCap = 'round';
    if (ty === 'path' || ty === 'bridge') {
      ctx.strokeStyle = ty === 'bridge' ? '#8a5a2a' : '#c98a45'; ctx.lineWidth = s * (ty === 'bridge' ? 0.3 : 0.2);
      ctx.beginPath();
      if (cell.conn & 1) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y + 1); }
      if (cell.conn & 2) { ctx.moveTo(cx, cy); ctx.lineTo(x + s - 1, cy); }
      if (cell.conn & 4) { ctx.moveTo(cx, cy); ctx.lineTo(cx, y + s - 1); }
      if (cell.conn & 8) { ctx.moveTo(cx, cy); ctx.lineTo(x + 1, cy); }
      ctx.stroke();
    } else if (ty === 'water') {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + s * 0.2, cy); ctx.quadraticCurveTo(x + s * 0.35, cy - s * 0.12, cx, cy); ctx.quadraticCurveTo(x + s * 0.65, cy + s * 0.12, x + s * 0.8, cy); ctx.stroke();
    } else if (ty === 'start' || ty === 'start2') {
      ctx.fillStyle = ty === 'start' ? '#ff8a2a' : '#f6f6f6'; ctx.strokeStyle = '#3b2a14'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.28, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b2a14'; ctx.beginPath(); ctx.arc(cx - s * 0.1, cy - s * 0.04, s * 0.04, 0, 6.2832); ctx.arc(cx + s * 0.1, cy - s * 0.04, s * 0.04, 0, 6.2832); ctx.fill();
    } else if (ty === 'goal' || ty === 'goal2') {
      star(ctx, cx, cy, s * 0.34, ty === 'goal' ? '#ffbe1a' : '#7ec8f2', '#8a5a00');
    } else if (ty === 'portal') {
      ctx.strokeStyle = '#8a4fd0'; ctx.lineWidth = s * 0.12; ctx.beginPath(); ctx.arc(cx, cy, s * 0.26, 0, 6.2832); ctx.stroke();
    } else if (ty === 'key') {
      ctx.strokeStyle = '#d19a1a'; ctx.fillStyle = '#ffd23f'; ctx.lineWidth = s * 0.08;
      ctx.beginPath(); ctx.arc(cx - s * 0.12, cy, s * 0.14, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + s * 0.28, cy); ctx.stroke();
    } else if (ty === 'door') {
      ctx.fillStyle = '#8a5a2a'; rr(ctx, cx - s * 0.2, cy - s * 0.28, s * 0.4, s * 0.56, s * 0.12); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx + s * 0.08, cy + s * 0.02, s * 0.04, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  function drawTile(ctx, sym, x, y, s, world) {
    var R = FW.Renderer;
    if (R && typeof R.drawTile === 'function') {
      try { ctx.save(); R.drawTile(ctx, sym, x, y, s, world); ctx.restore(); return; } catch (e) { ctx.restore(); }
    }
    fallbackTile(ctx, sym, x, y, s, world);
  }

  // ---------- общий рисунок доски (редактор и «уровень от друга») ----------
  function paintBoard(cv, m, o) {
    var wrap = cv.parentNode, W = Math.max(200, Math.floor(wrap.clientWidth || 300));
    var margin = o.handles ? M : 12;
    var cs = Math.min(o.maxCell || 56, Math.floor((W - margin * 2) / m.w)), hh = m.h * cs + margin + 12;
    var ox = Math.max(margin, Math.round((W - m.w * cs) / 2)), oy = margin;
    cv.style.width = W + 'px'; cv.style.height = hh + 'px';
    var ctx = UI.prepCanvas(cv, W, hh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, ox - 5, oy - 5, m.w * cs + 10, m.h * cs + 10, 12); ctx.fill();
    var x, y, i;
    for (y = 0; y < m.h; y++) for (x = 0; x < m.w; x++) drawTile(ctx, m.map[y].charAt(x), ox + x * cs, oy + y * cs, cs, m.world);
    for (i = 0; i < m.pins.length; i++) drawTile(ctx, 'pin', ox + m.pins[i].x * cs, oy + m.pins[i].y * cs, cs, m.world);
    ctx.lineCap = 'round';
    ctx.setLineDash([8, 6]);
    m.lines.forEach(function (l) {
      [['#ffffff', 6], ['#e0344f', 3.5]].forEach(function (st) {
        ctx.strokeStyle = st[0]; ctx.lineWidth = st[1];
        ctx.beginPath();
        if (l.axis === 'V') { ctx.moveTo(ox + l.at * cs, oy - 6); ctx.lineTo(ox + l.at * cs, oy + m.h * cs + 4); }
        else { ctx.moveTo(ox - 6, oy + l.at * cs); ctx.lineTo(ox + m.w * cs + 4, oy + l.at * cs); }
        ctx.stroke();
      });
    });
    ctx.setLineDash([]);
    var handles = [];
    if (o.handles) {
      var drawHandle = function (hx, hy, on) {
        ctx.beginPath(); ctx.arc(hx, hy, on ? 13 : 11, 0, 6.2832);
        ctx.fillStyle = on ? '#e0344f' : 'rgba(255,250,235,0.6)'; ctx.fill();
        ctx.lineWidth = on ? 3 : 2; ctx.strokeStyle = on ? '#ffffff' : '#8a6a3a'; ctx.stroke();
        ctx.strokeStyle = on ? '#ffffff' : '#6b4a1e'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (on) { ctx.moveTo(hx - 5, hy - 5); ctx.lineTo(hx + 5, hy + 5); ctx.moveTo(hx + 5, hy - 5); ctx.lineTo(hx - 5, hy + 5); }
        else { ctx.moveTo(hx - 5, hy); ctx.lineTo(hx + 5, hy); ctx.moveTo(hx, hy - 5); ctx.lineTo(hx, hy + 5); }
        ctx.stroke();
      };
      for (i = 1; i < m.w; i++) { var vh = { axis: 'V', at: i, x: ox + i * cs, y: oy - 17 }; handles.push(vh); drawHandle(vh.x, vh.y, E.toggleLine && lineOn(m, 'V', i), true); }
      for (i = 1; i < m.h; i++) { var hh2 = { axis: 'H', at: i, x: ox - 17, y: oy + i * cs }; handles.push(hh2); drawHandle(hh2.x, hh2.y, lineOn(m, 'H', i), false); }
    }
    return { cs: cs, ox: ox, oy: oy, W: W, H: hh, handles: handles };
  }
  function lineOn(m, axis, at) { return m.lines.some(function (l) { return l.axis === axis && l.at === at; }); }

  // ====================== Наряды ======================
  function outfitName(id) { return id ? t('outfit.' + id) : t('outfits.none'); }

  function bigScreen() { return (window.innerWidth || 0) >= 900 && (window.innerHeight || 0) >= 780; }
  // размеры карточки и героя в ней: крупно, подпись рядом
  function cardGeom() {
    var tall = (window.innerHeight || 800) >= 700;
    if (bigScreen()) return { w: 132, h: 112, s: 92 };
    if ((window.innerHeight || 800) < 780 && tall) return { w: 96, h: 76, s: 62 };
    return tall ? { w: 108, h: 90, s: 72 } : { w: 86, h: 68, s: 54 };
  }
  function drawOutfitCard(cv, id, locked) {
    var g = cardGeom(), grid = $('outfitGrid'), colW = Math.floor(((grid.clientWidth || (window.innerWidth - 32)) - 16) / 3) - 16;
    if (colW > 40 && g.w > colW) { g.s = Math.round(g.s * colW / g.w); g.w = colW; }
    var ctx = UI.prepCanvas(cv, g.w, g.h);
    UI.drawHeroFit(ctx, g.w / 2, 0, g.h, g.s, 'idle', id);
    if (locked) { // закрытый наряд: настоящие цвета, слегка приглушённые (не прозрачность: тело не просвечивает)
      ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(120,108,84,0.32)'; ctx.fillRect(0, 0, g.w, g.h); ctx.restore();
    }
    cv.style.width = g.w + 'px'; cv.style.height = g.h + 'px';
  }

  // герой наверху на островке текущего мира
  function drawStage() {
    var cv = $('outfitHero'), R = FW.Renderer, tall = (window.innerHeight || 800) >= 700, big = bigScreen();
    var mid = tall && (window.innerHeight || 800) < 780, W = big ? 300 : (tall ? 250 : 200), H = big ? 200 : (mid ? 140 : (tall ? 168 : 128)), ih = Math.round(H * 0.72), top = H - ih;
    var ctx = UI.prepCanvas(cv, W, H);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    var world = FW.LevelManager.worldOf(FW.LevelManager.nextPlayable());
    if (world === 7) { // огоньки гирлянды не должны попадать на лапы: мягкое золотистое сияние за героем перекрывает их
      var gr = ctx.createRadialGradient(W / 2, H * 0.5, 4, W / 2, H * 0.5, H * 0.52);
      gr.addColorStop(0, 'rgba(255,226,150,0.92)'); gr.addColorStop(0.55, 'rgba(255,205,110,0.5)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    if (R && R.drawIsland2D) {
      ctx.save(); ctx.translate(0, top);
      try { R.drawIsland2D(ctx, world, W, ih); } catch (e) { /* без островка */ }
      ctx.restore();
    }
    var size = Math.round(H * 0.5), oc = (adPick && adPlatform()) ? adPick : FW.Outfits.current(); // закрытый наряд, выбранный за рекламу, герой примеряет сразу (сохранение не меняется)
    var rx = W * 0.455, cyI = top + ih * 0.41, ry = Math.min(ih * 0.17, rx * 0.4);
    var soles = cyI + ry * 0.7, b = UI.heroBounds(size, oc);
    UI.drawHeroSafe(ctx, W / 2 - rx * 0.12, soles - 0.79 * b.bottom, size, 'happy', oc);
  }
  // короткий радостный отклик героя при выборе наряда
  function cheer() {
    var cv = $('outfitHero');
    if (!cv.animate || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    cv.animate([
      { transform: 'translateY(0) scale(1,1)', offset: 0 }, { transform: 'translateY(0) scale(1.06,0.92)', offset: 0.15 },
      { transform: 'translateY(-14px) scale(0.96,1.06)', offset: 0.45 }, { transform: 'translateY(0) scale(1.05,0.94)', offset: 0.75 },
      { transform: 'translateY(0) scale(1,1)', offset: 1 }
    ], { duration: 520, easing: 'ease-out' });
  }

  function fadeTop() { var s = $('outfitScroll'); s.style.setProperty('--fadeTop', Math.min(26, s.scrollTop) + 'px'); } // мягкое затухание сверху, когда список прокручен
  // ---- наряд за рекламу (только Яндекс Игры): закрытый наряд можно надеть до конца дня ----
  var adPick = null;
  function adPlatform() { var P = FW.Platform; return !!P && P.name === 'yandex' && P.hasRewarded(); }
  function renderAdBar() {
    var bar = $('outfitAd'), O = FW.Outfits;
    if (!bar) return;
    var show = !!adPick && adPlatform() && !O.wearable(adPick);
    bar.classList.toggle('hidden', !show);
    var oh = $('outfitHint'); if (oh) oh.classList.toggle('hidden', show); // общая подпись скрыта, пока есть кнопка и её подпись
    drawStage();
    if (!show) return;
    $('outfitAdLbl').textContent = t('outfits.wearAd');
    $('outfitAdNote').textContent = t('outfits.adDay');
  }
  function onOutfitAd() {
    var id = adPick, P = FW.Platform;
    if (!id || !adPlatform()) return;
    var btn = $('btnOutfitAd'); btn.disabled = true;
    P.rewarded(function (ok, why) {
      btn.disabled = false;
      if (ok && FW.Outfits.wearToday(id)) { adPick = null; renderOutfits(true); renderAdBar(); cheer(); }
      else $('outfitAdNote').textContent = t(why === 'closed' ? 'outfits.adClosed' : 'outfits.adFail');
    });
  }
  // название наряда целиком: сначала уменьшаем шрифт до 11px, если не помещается - переносим на вторую строку (ничего не обрезается)
  function fitNames(grid) {
    var names = grid.querySelectorAll('.oc-name'), i, nm, fs;
    for (i = 0; i < names.length; i++) {
      nm = names[i]; nm.style.fontSize = ''; nm.classList.remove('fit2');
      if (nm.scrollWidth <= nm.clientWidth + 1) continue;
      fs = parseFloat(window.getComputedStyle(nm).fontSize) || 14;
      while (nm.scrollWidth > nm.clientWidth + 1 && fs > 11) { fs -= 1; nm.style.fontSize = fs + 'px'; }
      if (nm.scrollWidth > nm.clientWidth + 1) nm.classList.add('fit2');
    }
  }
  function renderOutfits(keepScroll) {
    var O = FW.Outfits, st = O.stats(), cur = O.current(), grid = $('outfitGrid'), sc = $('outfitScroll'), keepTop = sc.scrollTop;
    grid.innerHTML = '';
    $('outfitStars').textContent = t('outfits.stars', { n: st.stars });
    var oh = $('outfitHint'); if (oh) { var hk = adPlatform() ? 'outfits.hintAd' : 'outfits.hint'; oh.setAttribute('data-i18n', hk); oh.textContent = t(hk); }
    var ids = [null].concat(O.ids);
    ids.forEach(function (id) {
      var locked = id !== null && !O.wearable(id), need = id ? O.need(id, st) : null;
      var byAd = id !== null && !O.isUnlocked(id, st) && !locked; // надет за рекламу до конца дня
      var adOk = locked && adPlatform();
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'outfit-card' + (locked ? ' locked' : '') + (id === cur ? (adPick ? ' worn' : ' on') : '') + (locked && adOk && id === adPick ? ' pick' : '');
      var cv = document.createElement('canvas'), nm = document.createElement('span'), sub = document.createElement('span');
      nm.className = 'oc-name'; nm.textContent = outfitName(id);
      sub.className = 'oc-sub';
      var needTxt = '';
      if (locked) {
        if (need.kind === 'stars') { needTxt = t('outfits.needStarsAria', { n: need.n }); sub.textContent = t('outfits.needStars', { n: need.n }) + ' '; var si = document.createElement('span'); si.className = 'oc-star'; si.innerHTML = UI.iconSvg('star', 12); sub.appendChild(si); }
        else { sub.textContent = t('outfits.needDays', { n: need.n }); needTxt = sub.textContent; }
      }
      var tx = document.createElement('span'); tx.className = 'oc-text'; tx.appendChild(nm); tx.appendChild(sub);
      b.appendChild(cv); b.appendChild(tx);
      if (id === cur) { var ck = document.createElement('span'); ck.className = 'oc-check'; ck.innerHTML = UI.iconSvg('check', 16); b.appendChild(ck); }
      if (locked) { var lk = document.createElement('span'); lk.className = 'oc-lock'; lk.innerHTML = UI.iconSvg('lock', 16); b.appendChild(lk); }
      b.setAttribute('aria-pressed', id === cur ? 'true' : 'false');
      b.setAttribute('aria-label', outfitName(id) + (locked ? ', ' + needTxt : ''));
      if (byAd) sub.textContent = t('outfits.adDay');
      if (locked && !adOk) b.setAttribute('aria-disabled', 'true');
      b.onclick = function () {
        if (locked) { if (adOk) { adPick = id; renderOutfits(true); renderAdBar(); } return; }
        adPick = null; renderAdBar();
        O.select(id);
        renderOutfits(true); cheer();
      };
      grid.appendChild(b);
      drawOutfitCard(cv, id, locked);
    });
    fitNames(grid);
    drawStage();
    if (keepScroll) sc.scrollTop = keepTop;
    else { // при открытии надетая карточка в зоне видимости
      var on = grid.querySelector('.outfit-card.on');
      sc.scrollTop = 0;
      if (on) { var r = on.getBoundingClientRect(), sr = sc.getBoundingClientRect(); if (r.bottom > sr.bottom - 24) sc.scrollTop = Math.max(0, r.top - sr.top - (sr.height - r.height) / 2); }
    }
    fadeTop();
  }

  // ====================== Редактор ======================
  var model = null, undoStack = [], tool = 'S', verified = null, msg = null;
  var clearArmed = false, deleteArmed = null, geo = null, stroke = null;

  function pushUndo() { undoStack.push(E.copy(model)); if (undoStack.length > 60) undoStack.shift(); }
  function symName(sym) {
    if (sym === 'pin') return t('tile.pin');
    if (sym === '.') return t('tile.erase');
    var m = { S: 'start', G: 'goal', s: 'start2', g: 'goal2', O: 'portal', K: 'key', D: 'door', '#': 'obstacle', '~': 'water', '=': 'bridge', '\u2016': 'bridge' };
    return t('tile.' + (m[sym] || 'path'));
  }

  function persist() { try { FW.Storage.setDraft(model); } catch (e) { /* ignore */ } }
  function changed() { // любое изменение сбрасывает результат проверки
    persist();
    verified = null; msg = null; clearArmed = false; deleteArmed = null;
    renderEditor();
  }

  function renderMsg() {
    var el = $('edMsg');
    el.textContent = msg ? t(msg.key, msg.p) : '';
    el.className = 'ed-msg' + (msg ? (msg.ok ? ' ok' : ' bad') : '');
    $('edActions').className = 'btn-row' + (verified ? '' : ' hidden');
    $('btnEdPlay').classList.toggle('hidden', !verified);
    $('btnEdCheck').classList.toggle('primary', !verified); // после успеха главная кнопка - «Играть»
  }

  function buildPalette() {
    var box = $('edPalette');
    box.innerHTML = '';
    $('edToolName').textContent = symName(tool);
    var items = E.PALETTE.filter(function (s) { return s !== '.'; }).concat(['pin', '.']);
    items.forEach(function (sym) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pick' + (sym === tool ? ' on' : '');
      b.setAttribute('aria-label', symName(sym)); b.setAttribute('aria-pressed', sym === tool ? 'true' : 'false');
      if (sym === '.') b.innerHTML = '<span class="ico">' + UI.iconSvg('close', 22) + '</span>';
      else {
        var cv = document.createElement('canvas'), ctx = UI.prepCanvas(cv, 96, 96);

        drawTile(ctx, sym === 'pin' ? '.' : sym, 0, 0, 96, model.world);
        if (sym === 'pin') drawTile(ctx, 'pin', 0, 0, 96, model.world);
        if (sym === 'pin') cv.className = 'contain';
        b.appendChild(cv);
      }
      b.onclick = function () {
        tool = sym; $('edToolName').textContent = symName(sym);
        var all = box.children;
        for (var i = 0; i < all.length; i++) { var on = all[i] === b; all[i].classList.toggle('on', on); all[i].setAttribute('aria-pressed', on ? 'true' : 'false'); }
      };
      box.appendChild(b);
    });
  }

  function renderList() {
    var list = $('edList'), items = FW.Storage.getCustom();
    list.innerHTML = '';
    if (!items.length) { var p = document.createElement('p'); p.className = 'center-note small'; p.textContent = t('editor.none'); list.appendChild(p); return; }
    items.forEach(function (it, i) {
      var row = document.createElement('div'); row.className = 'ed-row';
      var lbl = document.createElement('span'); lbl.className = 'er-name'; lbl.textContent = t('editor.mineItem', { n: i + 1, m: it.folds });
      var open = document.createElement('button'); open.type = 'button'; open.className = 'big-btn small';
      open.textContent = t('editor.open'); open.onclick = function () { openSaved(it.code); };
      var del = document.createElement('button'); del.type = 'button'; del.className = 'big-btn small danger';
      var armed = deleteArmed === it.code;
      del.textContent = armed ? t('editor.deleteConfirm') : t('editor.delete');
      del.setAttribute('aria-label', t('editor.delete') + ' ' + (i + 1));
      del.onclick = function () {
        if (!armed) { deleteArmed = it.code; renderList(); return; }
        deleteArmed = null; FW.Storage.removeCustom(it.code); renderList();
      };
      row.appendChild(lbl); row.appendChild(open); row.appendChild(del);
      list.appendChild(row);
    });
  }

  function renderEditor() {
    if (!model) return;
    $('edW').textContent = model.w; $('edH').textContent = model.h;
    $('edWMinus').disabled = model.w <= E.MIN; $('edWPlus').disabled = model.w >= E.MAX;
    $('edHMinus').disabled = model.h <= E.MIN; $('edHPlus').disabled = model.h >= E.MAX;
    $('edThemeName').textContent = FW.LevelManager.worldNameById(model.world);
    $('btnEdUndo').disabled = !undoStack.length;
    var cl = $('edClearLbl'); cl.textContent = t(clearArmed ? 'editor.clearConfirm' : 'editor.clear');
    renderMsg();
    renderList();
    var fine = !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches), hp = $('edHelp'), hk = fine ? 'editor.helpMouse' : 'editor.help';
    hp.setAttribute('data-i18n', hk); hp.textContent = t(hk);
    var cap = (window.innerWidth || 0) >= 900 ? Math.max(56, Math.min(104, Math.floor(((window.innerHeight || 800) - 330) / model.h))) : 56;
    geo = paintBoard($('edCanvas'), model, { handles: true, maxCell: cap });
  }

  function cellAt(px, py) {
    if (!geo) return null;
    var x = Math.floor((px - geo.ox) / geo.cs), y = Math.floor((py - geo.oy) / geo.cs);
    return (x >= 0 && y >= 0 && x < model.w && y < model.h) ? { x: x, y: y } : null;
  }
  function handleAt(px, py) {
    var best = null, bd = 23 * 23;
    geo.handles.forEach(function (hd) {
      var d = (hd.x - px) * (hd.x - px) + (hd.y - py) * (hd.y - py);
      if (d <= bd) { bd = d; best = hd; }
    });
    return best;
  }

  function applyAt(c) {
    if (!c) return false;
    var key = c.x + ',' + c.y;
    if (stroke.last === key) return false;
    stroke.last = key;
    var did = false;
    if (tool === 'pin') {
      if (stroke.pinOn === undefined) stroke.pinOn = !model.pins.some(function (p) { return p.x === c.x && p.y === c.y; });
      did = E.setPin(model, c.x, c.y, stroke.pinOn);
    } else did = E.setCell(model, c.x, c.y, tool);
    return did;
  }

  function onPointerDown(e) {
    if (!model || !geo) return;
    var r = $('edCanvas').getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (py < geo.oy + 2 || px < geo.ox + 2) {
      var hd = handleAt(px, py);
      if (hd) { pushUndo(); E.toggleLine(model, hd.axis, hd.at); changed(); }
      return;
    }
    stroke = { last: null, snap: E.copy(model), pushed: false, px: px, py: py };
    var did = applyAt(cellAt(px, py));
    if (did) { undoStack.push(stroke.snap); stroke.pushed = true; changed(); }
    try { $('edCanvas').setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  }
  function onPointerMove(e) {
    if (!stroke) return;
    var r = $('edCanvas').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, did = false;
    // быстрый жест даёт редкие события: закрашиваем все клетки вдоль отрезка от прошлой точки
    var x0 = stroke.px === undefined ? x : stroke.px, y0 = stroke.py === undefined ? y : stroke.py;
    var steps = Math.max(1, Math.ceil(Math.max(Math.abs(x - x0), Math.abs(y - y0)) / Math.max(8, geo.cs / 3)));
    for (var i = 1; i <= steps; i++) {
      if (applyAt(cellAt(x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps))) did = true;
    }
    stroke.px = x; stroke.py = y;
    if (did) {
      if (!stroke.pushed) { undoStack.push(stroke.snap); stroke.pushed = true; }
      changed();
    }
  }
  function onPointerUp() { stroke = null; }

  function doResize(dw, dh) {
    var w = clamp(model.w + dw, E.MIN, E.MAX), hh = clamp(model.h + dh, E.MIN, E.MAX);
    if (w === model.w && hh === model.h) return;
    pushUndo(); E.resize(model, w, hh); changed();
  }
  function setWorld(w) {
    model.world = (w + worldCount()) % worldCount(); persist();
    UI.applyTheme(model.world);
    verified = null; msg = null;
    buildPalette(); renderEditor();
  }

  function doCheck() {
    var r = E.check(model);
    if (r.ok) {
      verified = { def: E.toDef(model), res: r };
      msg = { key: 'editor.ok', p: { n: r.folds }, ok: true };
    } else { verified = null; msg = { key: 'editor.' + r.reason, ok: false }; }
    clearArmed = false;
    renderMsg(); renderEditor();
  }

  function afterShare(res, text) {
    if (res === 'shared') UI.toast(t('share.shared'));
    else if (res === 'copied') UI.toast(t('share.copied'));
    else if (res === 'manual') UI.showShareField(text);
  }
  function doShare() {
    if (!verified) return;
    var text = FW.Share.buildText({ title: t('share.custom'), stars: 3, folds: verified.res.folds, url: FW.Share.urlFor('level', verified.res.code) });
    FW.Share.send(text, function (r) { afterShare(r, text); });
  }
  function doSave() {
    if (!verified) return;
    var r = FW.Storage.addCustom(verified.res.code, verified.res.folds);
    UI.toast(t(r === 'ok' ? 'editor.saved' : r === 'full' ? 'editor.full' : r === 'dup' ? 'editor.dup' : 'editor.invalid'));
    renderList();
  }
  function openSaved(code) {
    var def = FW.Codec.decode(code);
    if (!def) { UI.toast(t('editor.invalid')); return; }
    pushUndo();
    model = E.fromDef(def); persist(); UI.applyTheme(model.world);
    clearArmed = false; deleteArmed = null;
    buildPalette();
    var r = E.check(model);
    verified = r.ok ? { def: E.toDef(model), res: r } : null;
    msg = r.ok ? { key: 'editor.ok', p: { n: r.folds }, ok: true } : { key: 'editor.' + r.reason, ok: false };
    renderEditor();
    var body = $('screenEditor').querySelector('.screen-body'); if (body) body.scrollTop = 0;
  }

  function showEditor() {
    if (!model) { // черновик из хранилища, а при первом входе - маленький готовый пример
      var dr = FW.Storage.getDraft();
      model = dr ? E.copy(dr) : E.fromDef({ world: 0, map: ['S\u2500..', '..\u2500G', '....'], pins: [], lines: [{ axis: 'V', at: 2 }] });
      undoStack = [];
    }
    UI.applyTheme(model.world);
    buildPalette();
    renderEditor();
  }

  // ====================== Уровень от друга ======================
  // доска «как в игре» (рамка, тонкие линии) через Renderer.render; запасной вариант - paintBoard без красных линий
  function paintLikeGame(cv, def) {
    var R = FW.Renderer, wrap = cv.parentNode;
    try {
      var W = Math.max(200, Math.floor(wrap.clientWidth || 300)), st = FW.Game.createLevelState(def);
      var H = Math.round(Math.min(W * 0.95, Math.max(220, (window.innerHeight || 600) * ((window.innerWidth || 0) >= 900 ? 0.56 : 0.42))));
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      var ctx = cv.getContext('2d');
      var v = { cssW: W, cssH: H, dpr: dpr, time: 0, state: st, world: def.world || 0, levelId: 0, selected: null, hoverMove: null, previewMove: null,
        confetti: null, pinWobble: null, hint: null, route: null, walk: null, route2: null, walk2: null, outfit: null, foldAnim: null };
      v.cs = R.fitCs(st.board, W, H);
      v.pos = R.centerPos(v, st.board);
      R.render(ctx, v);
      return true;
    } catch (e) { return false; }
  }
  var friend = null;
  function showFriend() {
    if (!friend) { UI.showScreen('Menu'); return; }
    $('frInfo').textContent = t('friend.info', { n: friend.folds });
    if (!paintLikeGame($('frCanvas'), friend.level)) paintBoard($('frCanvas'), E.fromDef(friend.def), { handles: false, maxCell: 52 });
  }

  function init(handlers) {
    UI = FW.UI; h = handlers || {};
    UI.registerScreen('Outfits', { parent: 'Menu', show: function () { adPick = null; renderOutfits(false); renderAdBar(); }, layout: function () { renderOutfits(true); } });
    UI.registerScreen('Editor', { parent: 'Menu', show: showEditor, layout: function () { if (model) renderEditor(); }, world: function () { return model ? model.world : 0; } });
    UI.registerScreen('Friend', { parent: 'Menu', show: showFriend, layout: showFriend, world: function () { return friend ? (friend.def.world || 0) : 0; } });
    var back = function () { UI.back(); };
    var osc = $('outfitScroll'); osc.addEventListener('scroll', fadeTop, { passive: true });
    $('btnOutfitAd').onclick = onOutfitAd;
    $('btnOutfitsBack').onclick = back; $('btnEditorBack').onclick = back; $('btnFriendBack').onclick = back;
    var cv = $('edCanvas');
    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', onPointerUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    $('edWMinus').onclick = function () { doResize(-1, 0); };
    $('edWPlus').onclick = function () { doResize(1, 0); };
    $('edHMinus').onclick = function () { doResize(0, -1); };
    $('edHPlus').onclick = function () { doResize(0, 1); };
    $('edThemePrev').onclick = function () { setWorld(model.world - 1); };
    $('edThemeNext').onclick = function () { setWorld(model.world + 1); };
    $('btnEdUndo').onclick = function () {
      if (!undoStack.length) return;
      model = undoStack.pop(); changed();
    };
    $('btnEdClear').onclick = function () {
      if (!clearArmed) { clearArmed = true; $('edClearLbl').textContent = t('editor.clearConfirm'); return; }
      pushUndo(); E.clear(model); changed();
    };
    $('btnEdCheck').onclick = doCheck;
    $('btnEdPlay').onclick = function () {
      if (!verified) return;
      if (h.onEditorPlay) h.onEditorPlay(E.playable(verified.def, verified.res), verified.res.code);
    };
    $('btnEdShare').onclick = doShare;
    $('btnEdSave').onclick = doSave;
    $('btnFrPlay').onclick = function () { if (friend && h.onFriendPlay) h.onFriendPlay(friend.level, friend.code); };
  }

  // чужой уровень из ссылки: result - FW.Editor.fromCode(...) с ok:true
  function openFriend(result) {
    friend = result;
    UI.showScreen('Friend');
  }

  FW.Screens = { init: init, openFriend: openFriend, drawTile: drawTile, _model: function () { return model; } };
})(window.FW = window.FW || {});
