// codec.js - код уровня: компактная строка [A-Za-z0-9_-] для ссылок, редактора и уровня дня. Без DOM.
// Формат: '1' (версия) + данные в base64url (по 6 бит) + 2 символа контрольной суммы.
// Данные (биты): ширина-2 (3), высота-2 (3), тема (4), клетки (по 6 бит: 5 - символ карты, 1 - булавка),
// число линий (4), линии (по 4 бита: ось 1 бит, at 3 бита).
// target и hint не хранятся (их считает решатель). decode(str) возвращает уровень или null и НИКОГДА не бросает исключений.
// Код каноничен: encode(decode(x)) === x для любого x, который decode принял.
(function (FW) {
  'use strict';

  var VERSION = '1';
  var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  // Символы карты в порядке кодирования (индекс = 5-битный код). Только символы из docs/RULES.md.
  var SYMS = '.#~SGO─│┌┐└┘├┤┬┴┼=‖KDsg';
  var MAX_LEN = 64;        // самый длинный корректный код ~48 символов
  var MIN_SIZE = 2, MAX_SIZE = 6, MAX_LINES = 10, MAX_WORLD = 11;
  var CHECK_CHARS = 2;

  function checksum(str) {
    var h = 7;
    for (var i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) & 4095;
    return ALPHABET.charAt(h >> 6) + ALPHABET.charAt(h & 63);
  }

  function count(map, ch) {
    var n = 0;
    for (var y = 0; y < map.length; y++) for (var x = 0; x < map[y].length; x++) if (map[y].charAt(x) === ch) n++;
    return n;
  }

  // Проверка уже разобранного уровня (общая для encode и decode). -> true/false
  function valid(def) {
    if (!def || typeof def !== 'object') return false;
    var map = def.map, lines = def.lines, world = def.world === undefined ? 0 : def.world, pins = def.pins || [];
    if (!Array.isArray(map) || !Array.isArray(lines) || !Array.isArray(pins)) return false;
    var h = map.length, w = h ? (typeof map[0] === 'string' ? map[0].length : -1) : 0;
    if (h < MIN_SIZE || h > MAX_SIZE || w < MIN_SIZE || w > MAX_SIZE) return false;
    var y, x, i;
    for (y = 0; y < h; y++) {
      if (typeof map[y] !== 'string' || map[y].length !== w) return false;
      for (x = 0; x < w; x++) if (SYMS.indexOf(map[y].charAt(x)) < 0) return false;
    }
    if (count(map, 'S') !== 1 || count(map, 'G') !== 1) return false;
    var s2 = count(map, 's'), g2 = count(map, 'g');
    if (s2 > 1 || g2 > 1 || s2 !== g2) return false;
    var o = count(map, 'O');
    if (o !== 0 && o !== 2) return false;
    if (count(map, 'K') > 1 || count(map, 'D') > 1) return false;
    if (typeof world !== 'number' || world !== Math.floor(world) || world < 0 || world > MAX_WORLD) return false;
    if (lines.length > MAX_LINES) return false;
    var seen = {};
    for (i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (!ln || (ln.axis !== 'V' && ln.axis !== 'H')) return false;
      var max = (ln.axis === 'V' ? w : h) - 1;
      if (typeof ln.at !== 'number' || ln.at !== Math.floor(ln.at) || ln.at < 1 || ln.at > max) return false;
      var lk = ln.axis + ln.at;
      if (seen[lk]) return false;
      seen[lk] = true;
    }
    for (i = 0; i < pins.length; i++) {
      var p = pins[i];
      if (!p || typeof p.x !== 'number' || typeof p.y !== 'number' || p.x !== Math.floor(p.x) || p.y !== Math.floor(p.y)) return false;
      if (p.x < 0 || p.y < 0 || p.x >= w || p.y >= h) return false;
    }
    return true;
  }

  // -> строка кода или null, если уровень некорректен
  function encode(def) {
    try {
      if (!valid(def)) return null;
      var map = def.map, h = map.length, w = map[0].length, bits = [];
      var put = function (v, n) { for (var i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
      put(w - MIN_SIZE, 3); put(h - MIN_SIZE, 3); put(def.world || 0, 4);
      var pinned = {};
      (def.pins || []).forEach(function (p) { pinned[p.y * w + p.x] = true; });
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          put(SYMS.indexOf(map[y].charAt(x)), 5);
          put(pinned[y * w + x] ? 1 : 0, 1);
        }
      }
      put(def.lines.length, 4);
      for (var i = 0; i < def.lines.length; i++) { put(def.lines[i].axis === 'V' ? 0 : 1, 1); put(def.lines[i].at, 3); }
      while (bits.length % 6) bits.push(0);
      var s = VERSION;
      for (var b = 0; b < bits.length; b += 6) {
        var v = 0;
        for (var k = 0; k < 6; k++) v = (v << 1) | bits[b + k];
        s += ALPHABET.charAt(v);
      }
      return s + checksum(s);
    } catch (e) {
      return null;
    }
  }

  // -> { world, lines, map, pins } или null. Не бросает исключений на любом входе.
  function decode(str) {
    try {
      if (typeof str !== 'string') return null;
      if (str.length < 1 + CHECK_CHARS + 1 || str.length > MAX_LEN) return null;
      if (!/^[A-Za-z0-9_-]+$/.test(str)) return null;
      if (str.charAt(0) !== VERSION) return null;
      var body = str.slice(0, str.length - CHECK_CHARS);
      if (checksum(body) !== str.slice(str.length - CHECK_CHARS)) return null;

      var bits = [], i;
      for (i = 1; i < body.length; i++) {
        var v = ALPHABET.indexOf(body.charAt(i));
        for (var k = 5; k >= 0; k--) bits.push((v >> k) & 1);
      }
      var pos = 0, bad = false;
      var get = function (n) {
        var r = 0;
        for (var j = 0; j < n; j++) {
          if (pos >= bits.length) { bad = true; return 0; }
          r = (r << 1) | bits[pos++];
        }
        return r;
      };
      var w = get(3) + MIN_SIZE, h = get(3) + MIN_SIZE, world = get(4);
      if (bad || w > MAX_SIZE || h > MAX_SIZE) return null;
      var map = [], pins = [];
      for (var y = 0; y < h; y++) {
        var row = '';
        for (var x = 0; x < w; x++) {
          var code = get(5), pin = get(1);
          if (bad || code >= SYMS.length) return null;
          row += SYMS.charAt(code);
          if (pin) pins.push({ x: x, y: y });
        }
        map.push(row);
      }
      var n = get(4);
      if (bad || n > MAX_LINES) return null;
      var lines = [];
      for (i = 0; i < n; i++) {
        var axis = get(1) ? 'H' : 'V', at = get(3);
        if (bad) return null;
        lines.push({ axis: axis, at: at });
      }
      var def = { world: world, lines: lines, map: map, pins: pins };
      if (!valid(def)) return null;
      if (encode(def) !== str) return null;   // строго: лишние/ненулевые биты, нестандартная запись
      return def;
    } catch (e) {
      return null;
    }
  }

  FW.Codec = { encode: encode, decode: decode, VERSION: VERSION, SYMBOLS: SYMS };
})(window.FW = window.FW || {});
