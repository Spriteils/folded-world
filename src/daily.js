// daily.js - уровень дня: даты, выбор уровня из FW.DailyPool, серия дней. Без DOM, дата всегда приходит параметром.
// Дата - строка 'YYYY-MM-DD' (местная). Арифметика через Date.UTC: переход на летнее время ничего не ломает.
(function (FW) {
  'use strict';

  var BASE = '2026-01-05';           // фиксированный понедельник: от него считаются недели
  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // -> номер дня от 1970-01-01 или null, если строка не настоящая дата
  function dayNumber(str) {
    var m = typeof str === 'string' ? DATE_RE.exec(str) : null;
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var ms = Date.UTC(y, mo - 1, d);
    var dt = new Date(ms);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return Math.round(ms / 86400000);
  }

  function fromDayNumber(n) {
    var dt = new Date(n * 86400000);
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }

  function addDays(str, k) {
    var n = dayNumber(str);
    return n === null ? null : fromDayNumber(n + k);
  }

  // местная дата для объекта Date (не UTC)
  function dateString(dt) {
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  }
  function todayString() { return dateString(new Date()); }


  // номер загадки: №1 = 2026-12-20, раньше - 1
  var FIRST = '2026-12-20';
  function number(str) {
    var n = dayNumber(str), b = dayNumber(FIRST);
    return n === null ? null : Math.max(1, n - b + 1);
  }

  // дата из ссылки #daily=...: плохая или позже, чем завтра -> сегодня. -> { date, other }
  function resolveDate(raw, today) {
    var t = dayNumber(today), n = typeof raw === 'string' ? dayNumber(raw) : null;
    if (t === null) return { date: today, other: false };
    if (n === null || n > t + 1) return { date: today, other: false };
    return { date: fromDayNumber(n), other: n !== t };
  }
  function mod(a, n) { return ((a % n) + n) % n; }

  // 0 = понедельник ... 6 = воскресенье
  function weekday(str) {
    var n = dayNumber(str);
    return n === null ? null : mod(n + 3, 7); // 1970-01-01 был четвергом
  }

  // номер недели от BASE (может быть отрицательным для дат до BASE)
  function weekNumber(str) {
    var n = dayNumber(str), b = dayNumber(BASE);
    return n === null ? null : Math.floor((n - b) / 7);
  }

  function pool() {
    var p = FW.DailyPool;
    return Array.isArray(p) && p.length === 7 ? p : null;
  }

  // код уровня дня или null (нет пула, плохая дата, пустой список)
  function codeFor(str) {
    var p = pool(), wd = weekday(str);
    if (!p || wd === null) return null;
    var list = p[wd];
    if (!Array.isArray(list) || !list.length) return null;
    var code = list[mod(weekNumber(str), list.length)];
    return typeof code === 'string' ? code : null;
  }

  // кнопка уровня дня доступна, только если есть пул и из него решается взять код на сегодня
  function available(str) { return codeFor(str) !== null; }

  // daily: { lastDay, streak, bestStreak, bestDay, bestFolds } -> новый объект после победы в день str
  function recordWin(daily, str, folds) {
    var src = daily || {};
    var d = {
      lastDay: src.lastDay || null, streak: src.streak | 0, bestStreak: src.bestStreak | 0,
      bestDay: src.bestDay || null, bestFolds: src.bestFolds | 0
    };
    var today = dayNumber(str);
    if (today === null) return d;
    var last = d.lastDay ? dayNumber(d.lastDay) : null;
    if (last !== null && today === last) { // повтор в тот же день: серия не растёт, лучший результат улучшается
      if (d.bestDay !== str || !d.bestFolds || folds < d.bestFolds) { d.bestDay = str; d.bestFolds = folds; }
    } else if (last !== null && today < last) {
      return d; // часы перевели назад: ничего не ломаем и не накручиваем
    } else {
      d.streak = (last !== null && last + 1 === today) ? d.streak + 1 : 1;
      d.lastDay = str; d.bestDay = str; d.bestFolds = folds;
    }
    if (d.streak > d.bestStreak) d.bestStreak = d.streak;
    return d;
  }

  // что показать в меню: { passed, streak, folds }
  function view(daily, str) {
    var today = dayNumber(str), last = daily && daily.lastDay ? dayNumber(daily.lastDay) : null;
    var passed = last !== null && last === today;
    var streak = 0;
    if (last !== null && today !== null && (today <= last || last + 1 === today)) streak = daily.streak | 0; // сегодня, вчера, часы назад
    return { passed: passed, streak: streak, folds: passed && daily.bestDay === str ? daily.bestFolds : 0 };
  }

  FW.Daily = {
    BASE: BASE, number: number, resolveDate: resolveDate, FIRST: FIRST, dayNumber: dayNumber, addDays: addDays, dateString: dateString, todayString: todayString,
    weekday: weekday, weekNumber: weekNumber, codeFor: codeFor, available: available, recordWin: recordWin, view: view,
    short: function (str) { var m = typeof str === 'string' ? DATE_RE.exec(str) : null; return m ? m[3] + '.' + m[2] : ''; }
  };
})(window.FW = window.FW || {});
