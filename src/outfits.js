// outfits.js - наряды героя: пороги по звёздам и серии дней. Без DOM.
// stats: { stars: всего звёзд, streak: лучшая серия дней }.
(function (FW) {
  'use strict';

  var LIST = [
    { id: 'scarf', stars: 10 }, { id: 'cap', stars: 25 }, { id: 'bow', stars: 40 }, { id: 'flowers', stars: 50 }, { id: 'glasses', stars: 60 },
    { id: 'headphones', stars: 75 }, { id: 'beanie', stars: 85 }, { id: 'pirate', stars: 100 }, { id: 'crown', stars: 115 }, { id: 'cape', stars: 130 },
    { id: 'wizard', stars: 150 }, { id: 'astronaut', stars: 180 }, { id: 'santa', days: 3 }, { id: 'star', days: 7 }
  ];

  function find(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }

  function unlocked(o, st) {
    if (o.days) return (st.streak | 0) >= o.days;
    return (st.stars | 0) >= o.stars;
  }
  function isUnlocked(id, st) { var o = find(id); return !!o && unlocked(o, st || {}); }

  function unlockedIds(st) { return LIST.filter(function (o) { return unlocked(o, st); }).map(function (o) { return o.id; }); }

  // сколько ещё нужно: { kind: 'stars'|'days', n } или null, если уже открыт
  function need(id, st) {
    var o = find(id);
    if (!o || unlocked(o, st)) return null;
    return o.days ? { kind: 'days', n: o.days - (st.streak | 0) } : { kind: 'stars', n: o.stars - (st.stars | 0) };
  }

  // какие наряды открылись между двумя состояниями
  function newly(before, after) {
    return LIST.filter(function (o) { return !unlocked(o, before) && unlocked(o, after); }).map(function (o) { return o.id; });
  }

  function stats() {
    var S = FW.Storage;
    return { stars: S.totalStars(), streak: S.getDaily().bestStreak };
  }

  // наряд, надетый за рекламу до конца дня (только площадка с рекламой): id или null; истёкший тихо снимается
  function adToday() {
    var S = FW.Storage, a = S.getAdOutfit && S.getAdOutfit();
    if (!a) return null;
    var today = FW.Daily ? FW.Daily.todayString() : null;
    if (a.day === today) return a.id;
    if (a.day < today) { try { S.setAdOutfit(null); } catch (e) { /* ignore */ } } // истёк
    return null;
  }
  function wearable(id) { return !!id && (isUnlocked(id, stats()) || adToday() === id); }

  // выбранный наряд, если его можно носить (открыт или взят за рекламу на сегодня); иначе null
  function current() {
    var id = FW.Storage.getOutfit();
    return id && wearable(id) ? id : null;
  }

  function select(id) {
    if (id !== null && !wearable(id)) return false;
    FW.Storage.setOutfit(id);
    return true;
  }
  // наряд за рекламу: надеть закрытый наряд до конца сегодняшнего дня
  function wearToday(id) {
    if (!find(id) || !FW.Daily) return false;
    FW.Storage.setAdOutfit(id, FW.Daily.todayString());
    FW.Storage.setOutfit(id);
    return true;
  }

  FW.Outfits = {
    LIST: LIST, ids: LIST.map(function (o) { return o.id; }), isUnlocked: isUnlocked, unlockedIds: unlockedIds, need: need,
    newly: newly, stats: stats, current: current, select: select, adToday: adToday, wearable: wearable, wearToday: wearToday
  };
})(window.FW = window.FW || {});
