// Локализация: словари ru/en, t(key, params), data-i18n в HTML. Язык: сохранённый, иначе navigator.language (ru* -> ru, остальное -> en).
// data-i18n="key" - textContent; data-i18n-aria="key" - aria-label. Смена языка применяется сразу (без перезагрузки).
(function (FW) {
  'use strict';

  var ru = {
    'app.subtitle': 'Сложи мир — найди дорогу',
    'menu.play': 'Играть', 'menu.worlds': 'Миры', 'menu.settings': 'Настройки',
    'hud.undo': 'Отмена', 'hud.restart': 'Заново', 'hud.hint': 'Подсказка',
    'hud.counter': 'Сгибы: {n} / цель {m}', 'hud.level': 'Уровень {n}',
    'aria.backLevels': 'К уровням', 'aria.pause': 'Пауза', 'aria.stars': 'Звёзды', 'aria.back': 'Назад', 'aria.lang': 'Язык',
    'aria.prevWorld': 'Предыдущий мир', 'aria.nextWorld': 'Следующий мир',
    'pause.title': 'Пауза', 'pause.resume': 'Продолжить', 'pause.restart': 'Заново', 'pause.menu': 'В меню',
    'win.title': 'Уровень пройден!', 'win.folds': 'Сгибов: {n} (цель {m})',
    'win.allDone': 'Все уровни пройдены!', 'win.last': 'Это последний уровень. Вернись к непройденным!',
    'win.next': 'Дальше', 'win.retry': 'Ещё раз', 'win.menu': 'В меню',
    'worlds.title': 'Миры', 'levels.title': 'Уровни', 'settings.title': 'Настройки',
    'worlds.soon': 'Скоро', 'worlds.locked': 'Закрыт', 'worlds.after': 'Пройди: {w}',
    'levels.locked': 'Пройди предыдущий мир, чтобы открыть этот',
    'settings.music': 'Музыка', 'settings.sfx': 'Эффекты', 'settings.vibration': 'Вибрация', 'settings.language': 'Язык',
    'settings.on': 'Вкл', 'settings.off': 'Выкл', 'settings.langName': 'Русский',
    'settings.reset': 'Сбросить прогресс', 'settings.resetConfirm': 'Нажми ещё раз для сброса', 'settings.resetDone': 'Прогресс сброшен',
    'settings.tutorial': 'Показать обучение снова',
    'toast.noFold': 'Так сложить нельзя', 'toast.nothingUndo': 'Нечего отменять',
    'toast.already': 'Уровень уже в начальном состоянии', 'toast.hintStart': 'Подсказка работает с начала уровня — нажми «Заново»',
    'toast.noLine': 'Для такого свайпа нет линии сгиба', 'toast.otherSide': 'Так сложить нельзя — попробуй другую сторону',
    'world.0': 'Зелёный остров', 'world.1': 'Пустыня', 'world.2': 'Ледяной остров', 'world.3': 'Волшебный лес',
    'world.4': 'Облачный край', 'world.5': 'Лунная долина',
    'toast.pinned': 'Булавка держит лист',
    'why.size': 'Эта половина больше: сложи другую', 'why.lay': 'ляжет на', 'why.over': 'накроет',
    'why.cover': '{a} {v} {b}: так нельзя', 'why.n.start': 'Лисёнок', 'why.n.goal': 'Звезда', 'why.n.start2': 'Панда', 'why.n.goal2': 'Сердечко',
    'why.n.obstacle': 'Камень', 'why.n.water': 'Вода', 'why.n.door': 'Дверь', 'why.n.key': 'Ключ', 'why.n.portal': 'Портал', 'why.n.bridge': 'Мост', 'why.n.path': 'Дорога',
    'why.a.start': 'лисёнка', 'why.a.goal': 'звезду', 'why.a.start2': 'панду', 'why.a.goal2': 'сердечко',
    'why.a.obstacle': 'камень', 'why.a.water': 'воду', 'why.a.door': 'дверь', 'why.a.key': 'ключ', 'why.a.portal': 'портал', 'why.a.bridge': 'мост', 'why.a.path': 'дорогу',
    'status.foxRoad': 'Панда дошла! Лисёнку ещё нужна дорога', 'status.foxKey': 'Панда дошла! Лисёнку нужен ключ',
    'status.pandaRoad': 'Лисёнок дошёл! Панде ещё нужна дорога', 'status.pandaKey': 'Лисёнок дошёл! Панде нужен ключ',
    'toast.deadEnd': 'Больше складывать некуда. Отмени сгиб', 'toast.passBy': 'Дорога идёт мимо: сбоку входа нет',
    'dead.foxRoad': 'Лисёнку не хватает дороги, а складывать больше некуда. Отмени сгиб', 'dead.foxKey': 'Лисёнку не хватает ключа, а складывать больше некуда. Отмени сгиб',
    'dead.pandaRoad': 'Панде не хватает дороги, а складывать больше некуда. Отмени сгиб', 'dead.pandaKey': 'Панде не хватает ключа, а складывать больше некуда. Отмени сгиб',
    'tut.tap': 'Нажми на линию сгиба', 'tut.swipe': 'Теперь смахни в сторону руки',
    'tut.skip': 'Пропустить', 'tut.gotit': 'Понятно',
    'tut.undo': 'Ошибся? «Отмена» вернёт последний сгиб, «Заново» начнёт уровень сначала.',
    'tut.water': 'Вода топит дорогу: следи, чтобы путь не оказался на воде.',
    'tut.bridge': 'Мост остаётся дорогой, даже если сложен поверх воды.',
    'tut.pin': 'Булавка прикалывает клетку: половину с булавкой складывать нельзя. Но накрыть её другой половиной можно.',
    'tut.portal': 'Два портала связаны: войдя в один, герой выйдет из другого.',
    'tip.fold': 'Нажми на линию и смахни, чтобы сложить',
    'tip.mirror': 'Сгиб зеркалит рисунок: угол переворачивается',
    'tip.small': 'Складывается только меньшая половина',
    'tip.water': 'Вода топит дорогу: не клади путь на воду',
    'tip.bridge': 'Мост ложится поверх воды и остаётся дорогой',
    'tip.pin': 'Клетку с булавкой сгибать нельзя', 'tip.portal': 'Портал переносит к другому порталу',
    'tip.key': 'Сначала возьми ключ, потом войди в дверь', 'tip.two': 'Проложи дорогу обоим героям',
    'hud.best': 'Рекорд',
    'world.6': 'Старый замок', 'world.7': 'Город фонарей', 'world.8': 'Подводный риф', 'world.9': 'Вулкан', 'world.10': 'Сад сакуры', 'world.11': 'Карамельная страна',
    'tut.key': 'Ключ открывает дверь: сначала пройди через ключ, потом через дверь.',
    'tut.two': 'Теперь героев двое: проведи лису и панду к их финишам. Дороги могут пересекаться.',
    'menu.daily': 'Загадка дня', 'menu.outfits': 'Наряды', 'menu.editor': 'Редактор',
    'daily.sub': '{d}, серия {n}', 'daily.subNew': '{d}', 'daily.done': 'Пройден', 'daily.tomorrow': 'Новый уровень завтра',
    'daily.streak': 'Серия: {n}', 'daily.name': 'Загадка дня {d}',
    'mode.daily': 'Загадка дня', 'mode.custom': 'Мой уровень', 'mode.check': 'Проверка', 'mode.friend': 'Уровень от друга',
    'toast.hintDead': 'Отсюда не дойти, сделай шаг назад', 'toast.oneDone': 'Один готов, теперь второй',
    'win.share': 'Поделиться', 'win.toEditor': 'В редактор', 'win.newOutfit': 'Новый наряд: {name}', 'win.newOutfits': 'Новые наряды: {names}',
    'pause.toEditor': 'В редактор',
    'daily.title': 'Загадка дня №{n}', 'daily.reward': 'Ещё {n} {n|день|дня|дней} — наряд «{name}»', 'daily.newTomorrow': 'Новая загадка завтра', 'daily.otherNote': 'Загадка другого дня: серия не меняется', 'daily.firstTry': 'Результат дня - первая попытка', 'daily.solve': 'Реши сегодняшнюю',
    'share.dailyHead': 'Folded World №{n}', 'share.foldsPre': 'Сгибы', 'win.foldsLine': 'Сгибы {n}/{m}', 'share.noHints': 'без подсказок', 'share.hints': '{n} {n|подсказка|подсказки|подсказок}',
    'daily.guestNote': 'Это загадка за {d}', 'hud.hintN': 'Подсказка · {n}', 'hud.hintAd': '+3 подсказки', 'hud.hintAdSub': 'за рекламу', 'hud.hintAdAria': 'Ещё 3 подсказки за рекламу',
    'outfits.wearAd': 'Надеть сегодня за рекламу', 'outfits.adDay': 'Только до конца дня', 'outfits.adFail': 'Реклама не загрузилась, попробуй позже', 'outfits.adClosed': 'Досмотри рекламу до конца, чтобы надеть наряд', 'outfits.adOn': 'Наряд на сегодня', 'win.crown': 'Идеальный результат',
    'load.title': 'Folded World',
    'share.foldsN': '{n} {n|сгиб|сгиба|сгибов}', 'share.undosN': '{n} {n|отмена|отмены|отмен}', 'share.noUndos': 'без отмен', 'share.ask': 'А ты сможешь?',
    'win.perfect': 'Идеально!', 'win.solved': 'Решено!', 'win.streakDays': 'Серия: {n} {n|день|дня|дней}',
    'win.legend.k': 'сгиб остался', 'win.legend.u': 'отменён', 'win.toFriendDaily': 'К загадке друга', 'win.toFriendLevel': 'К уровню друга',
    'trial.title': 'Один пробный сгиб', 'trial.skipDaily': 'Сразу к загадке', 'trial.skipLevel': 'Сразу к уровню',
    'tip.waterBridge': 'Вода топит дорогу, а мост — нет',
    'win.sendPreview': 'Отправится:', 'win.playToday': 'Сыграть сегодняшнюю', 'win.startFirst': 'Начать с первого уровня',
    'tip.newcomer': 'Нажми на пунктир и смахни', 'tip.circle': 'Кружок соединяется с дорогой с любой стороны',
    'pause.skip': 'Пропустить уровень', 'toast.skipHint': 'Не получается? Уровень можно пропустить в паузе', 'level.skippedAria': 'пропущен',
    'share.head': 'Folded World: {title}', 'share.folds': 'сгибов: {n}', 'share.copied': 'Текст скопирован',
    'share.shared': 'Отправлено', 'share.manual': 'Скопируй текст и отправь друзьям', 'share.close': 'Закрыть',
    'share.level': 'Уровень {n}', 'share.custom': 'Мой уровень', 'share.daily': 'Загадка дня {d}',
    'outfits.title': 'Наряды', 'outfits.stars': 'Звёзд собрано: {n}', 'outfits.needStars': 'Ещё {n}', 'outfits.needStarsAria': 'ещё {n} {n|звезда|звезды|звёзд}',
    'outfits.needDays': 'Ещё {n} дн.', 'outfits.none': 'Без наряда', 'outfits.hint': 'Нажми на открытый наряд, чтобы надеть', 'outfits.hintAd': 'Закрытый наряд можно надеть на день за рекламу',
    'outfit.scarf': 'Шарф', 'outfit.cap': 'Кепка', 'outfit.bow': 'Бантик', 'outfit.glasses': 'Очки',
    'outfit.beanie': 'Шапка', 'outfit.crown': 'Корона', 'outfit.wizard': 'Колпак', 'outfit.star': 'Звезда',
    'outfit.flowers': 'Венок', 'outfit.headphones': 'Наушники', 'outfit.pirate': 'Пират', 'outfit.cape': 'Плащ', 'outfit.santa': 'Новогодний колпак', 'outfit.astronaut': 'Космонавт',
    'settings.resetNote': 'Сотрутся звёзды, дни подряд и наряды. Твои уровни из редактора останутся.',
    'editor.title': 'Редактор', 'editor.help': 'Рисуй пальцем. Линию сгиба добавляй кружком на краю поля между клетками.',
    'editor.helpMouse': 'Рисуй мышью: выбери плитку справа и води по полю. Линию сгиба добавляй кружком на краю поля между клетками.',
    'editor.width': 'Ширина', 'editor.height': 'Высота', 'editor.theme': 'Тема', 'editor.less': 'Меньше', 'editor.more': 'Больше',
    'editor.undo': 'Отмена', 'editor.clear': 'Очистить', 'editor.clearConfirm': 'Точно очистить?', 'editor.check': 'Проверить',
    'editor.play': 'Играть', 'editor.share': 'Поделиться', 'editor.save': 'Сохранить', 'editor.saved': 'Сохранено',
    'editor.full': 'Уже 20 уровней: удали ненужный', 'editor.dup': 'Такой уровень уже сохранён', 'editor.mine': 'Мои уровни',
    'editor.none': 'Пока пусто', 'editor.open': 'Открыть', 'editor.delete': 'Удалить', 'editor.deleteConfirm': 'Точно?',
    'editor.mineItem': 'Уровень {n}: сгибов {m}', 'editor.ok': 'Проходится за {n} {n|сгиб|сгиба|сгибов}',
    'editor.noStart': 'Нет старта', 'editor.noGoal': 'Нет финиша', 'editor.pair': 'Нужна пара: старт и финиш второго героя',
    'editor.portals': 'Нужны два портала', 'editor.noLines': 'Добавь хотя бы одну линию сгиба', 'editor.unsolvable': 'Пройти нельзя',
    'editor.already': 'Дорога уже готова, складывать нечего', 'editor.tooBig': 'Слишком сложно для проверки', 'editor.invalid': 'Такой уровень не подходит',
    'editor.stale': 'Уровень изменился: проверь его ещё раз',
    'tile.start': 'Старт', 'tile.goal': 'Финиш', 'tile.path': 'Дорога', 'tile.bridge': 'Мост', 'tile.obstacle': 'Препятствие',
    'tile.water': 'Вода', 'tile.portal': 'Портал', 'tile.key': 'Ключ', 'tile.door': 'Дверь', 'tile.start2': 'Старт панды',
    'tile.goal2': 'Финиш панды', 'tile.erase': 'Ластик', 'tile.pin': 'Булавка',
    'friend.title': 'Уровень от друга', 'friend.info': 'Проверено: проходится за {n} {n|сгиб|сгиба|сгибов}', 'friend.play': 'Играть',
    'link.bad': 'Ссылка не подошла: уровень не открылся', 'link.unsolvable': 'В этой ссылке уровень пройти нельзя',
    'link.already': 'В этой ссылке дорога уже готова', 'link.tooBig': 'Уровень из ссылки слишком сложный для проверки',
    'aria.menuOutfits': 'Наряды', 'aria.share': 'Поделиться'
  };

  var en = {
    'app.subtitle': 'Fold the world, find the road',
    'menu.play': 'Play', 'menu.worlds': 'Worlds', 'menu.settings': 'Settings',
    'hud.undo': 'Undo', 'hud.restart': 'Restart', 'hud.hint': 'Hint',
    'hud.counter': 'Folds: {n} / goal {m}', 'hud.level': 'Level {n}',
    'aria.backLevels': 'Back to levels', 'aria.pause': 'Pause', 'aria.stars': 'Stars', 'aria.back': 'Back', 'aria.lang': 'Language',
    'aria.prevWorld': 'Previous world', 'aria.nextWorld': 'Next world',
    'pause.title': 'Paused', 'pause.resume': 'Resume', 'pause.restart': 'Restart', 'pause.menu': 'Menu',
    'win.title': 'Level complete!', 'win.folds': 'Folds: {n} (goal {m})',
    'win.allDone': 'All levels complete!', 'win.last': 'That was the last level. Go back to the ones you missed!',
    'win.next': 'Next', 'win.retry': 'Retry', 'win.menu': 'Menu',
    'worlds.title': 'Worlds', 'levels.title': 'Levels', 'settings.title': 'Settings',
    'worlds.soon': 'Soon', 'worlds.locked': 'Locked', 'worlds.after': 'Finish: {w}',
    'levels.locked': 'Finish the previous world to unlock this one',
    'settings.music': 'Music', 'settings.sfx': 'Effects', 'settings.vibration': 'Vibration', 'settings.language': 'Language',
    'settings.on': 'On', 'settings.off': 'Off', 'settings.langName': 'English',
    'settings.reset': 'Reset progress', 'settings.resetConfirm': 'Tap again to reset', 'settings.resetDone': 'Progress reset',
    'settings.tutorial': 'Show tutorial again',
    'toast.noFold': "Can't fold that way", 'toast.nothingUndo': 'Nothing to undo',
    'toast.already': 'The level is already at the start', 'toast.hintStart': 'Hints work from the start: tap Restart',
    'toast.noLine': 'No fold line for that swipe', 'toast.otherSide': "Can't fold that way. Try the other side",
    'world.0': 'Green Island', 'world.1': 'Desert', 'world.2': 'Frozen Island', 'world.3': 'Magic Forest',
    'world.4': 'Cloud Realm', 'world.5': 'Moon Valley',
    'toast.pinned': 'A pin holds the sheet',
    'why.size': 'This half is bigger: fold the other one', 'why.lay': 'would land on', 'why.over': 'would cover',
    'why.cover': '{a} {v} {b}: can\'t fold', 'why.n.start': 'The fox', 'why.n.goal': 'The star', 'why.n.start2': 'The panda', 'why.n.goal2': 'The heart',
    'why.n.obstacle': 'The rock', 'why.n.water': 'The water', 'why.n.door': 'The door', 'why.n.key': 'The key', 'why.n.portal': 'The portal', 'why.n.bridge': 'The bridge', 'why.n.path': 'The road',
    'why.a.start': 'the fox', 'why.a.goal': 'the star', 'why.a.start2': 'the panda', 'why.a.goal2': 'the heart',
    'why.a.obstacle': 'the rock', 'why.a.water': 'the water', 'why.a.door': 'the door', 'why.a.key': 'the key', 'why.a.portal': 'the portal', 'why.a.bridge': 'the bridge', 'why.a.path': 'the road',
    'status.foxRoad': 'Panda is home! Fox still needs a road', 'status.foxKey': 'Panda is home! Fox needs the key',
    'status.pandaRoad': 'Fox is home! Panda still needs a road', 'status.pandaKey': 'Fox is home! Panda needs the key',
    'toast.deadEnd': 'No more folds. Undo a fold', 'toast.passBy': 'This road passes by: no way in from the side',
    'dead.foxRoad': 'Fox lacks a road and there are no folds left. Undo a fold', 'dead.foxKey': 'Fox lacks the key and there are no folds left. Undo a fold',
    'dead.pandaRoad': 'Panda lacks a road and there are no folds left. Undo a fold', 'dead.pandaKey': 'Panda lacks the key and there are no folds left. Undo a fold',
    'tut.tap': 'Tap the fold line', 'tut.swipe': 'Now swipe in the direction of the hand',
    'tut.skip': 'Skip', 'tut.gotit': 'Got it',
    'tut.undo': 'Made a mistake? Undo takes back your last fold, Restart begins the level again.',
    'tut.water': 'Water drowns the road: keep your path off the water.',
    'tut.bridge': 'A bridge stays a road, even when folded over water.',
    'tut.pin': 'A pin fastens its square: a half with a pin cannot be folded, but you can fold another half over it.',
    'tut.portal': 'The two portals are linked: step into one and the hero comes out of the other.',
    'tip.fold': 'Tap a line, then swipe to fold',
    'tip.mirror': 'A fold mirrors the picture: corners flip',
    'tip.small': 'Only the smaller half can fold',
    'tip.water': 'Water drowns the road: keep the path off it',
    'tip.bridge': 'A bridge stays a road, even over water',
    'tip.pin': 'A pinned cell cannot be folded', 'tip.portal': 'A portal carries you to the other portal',
    'tip.key': 'Take the key first, then enter the door', 'tip.two': 'Build a road for both heroes',
    'hud.best': 'Best',
    'world.6': 'Old Castle', 'world.7': 'Lantern Town', 'world.8': 'Coral Reef', 'world.9': 'Volcano', 'world.10': 'Sakura Garden', 'world.11': 'Candy Land',
    'tut.key': 'The key opens the door: pass through the key first, then through the door.',
    'tut.two': 'Now there are two heroes: bring the fox and the panda to their own goals. Roads may cross.',
    'menu.daily': 'Daily puzzle', 'menu.outfits': 'Outfits', 'menu.editor': 'Editor',
    'daily.sub': '{d}, streak {n}', 'daily.subNew': '{d}', 'daily.done': 'Done', 'daily.tomorrow': 'A new level tomorrow',
    'daily.streak': 'Streak: {n}', 'daily.name': 'Daily puzzle {d}',
    'mode.daily': 'Daily puzzle', 'mode.custom': 'My level', 'mode.check': 'Test play', 'mode.friend': 'Level from a friend',
    'toast.hintDead': 'No way from here. Take a step back', 'toast.oneDone': 'One is home, now the other',
    'win.share': 'Share', 'win.toEditor': 'To editor', 'win.newOutfit': 'New outfit: {name}', 'win.newOutfits': 'New outfits: {names}',
    'pause.toEditor': 'To editor',
    'daily.title': 'Daily puzzle #{n}', 'daily.reward': '{n} more {n|day|days}: the "{name}" outfit', 'daily.newTomorrow': 'New puzzle tomorrow', 'daily.otherNote': "Another day's puzzle: your streak stays", 'daily.firstTry': 'Your result of the day is your first try', 'daily.solve': "Solve today's puzzle",
    'share.dailyHead': 'Folded World #{n}', 'share.foldsPre': 'Folds', 'win.foldsLine': 'Folds {n}/{m}', 'share.noHints': 'no hints', 'share.hints': '{n} {n|hint|hints}',
    'daily.guestNote': 'This is the puzzle for {d}', 'hud.hintN': 'Hint · {n}', 'hud.hintAd': '+3 hints', 'hud.hintAdSub': 'watch an ad', 'hud.hintAdAria': '3 more hints for watching an ad',
    'outfits.wearAd': 'Wear today (watch an ad)', 'outfits.adDay': 'Until the end of the day', 'outfits.adFail': 'The ad did not load, try again later', 'outfits.adClosed': 'Watch the ad to the end to wear the outfit', 'outfits.adOn': 'Outfit for today', 'win.crown': 'Perfect result',
    'load.title': 'Folded World',
    'share.foldsN': '{n} {n|fold|folds}', 'share.undosN': '{n} {n|undo|undos}', 'share.noUndos': 'no undos', 'share.ask': 'Can you do it?',
    'win.perfect': 'Perfect!', 'win.solved': 'Solved!', 'win.streakDays': 'Streak: {n} {n|day|days}',
    'win.legend.k': 'fold kept', 'win.legend.u': 'undone', 'win.toFriendDaily': "To your friend's puzzle", 'win.toFriendLevel': "To your friend's level",
    'trial.title': 'One trial fold', 'trial.skipDaily': 'Straight to the puzzle', 'trial.skipLevel': 'Straight to the level',
    'tip.waterBridge': 'Water drowns the road, a bridge does not',
    'win.sendPreview': 'Will be sent:', 'win.playToday': "Play today's puzzle", 'win.startFirst': 'Start from level 1',
    'tip.newcomer': 'Tap the dashed line and swipe', 'tip.circle': 'A circle joins a road from any side',
    'pause.skip': 'Skip level', 'toast.skipHint': 'Stuck? You can skip this level in the pause menu', 'level.skippedAria': 'skipped',
    'share.head': 'Folded World: {title}', 'share.folds': 'folds: {n}', 'share.copied': 'Text copied',
    'share.shared': 'Sent', 'share.manual': 'Copy the text and send it to friends', 'share.close': 'Close',
    'share.level': 'Level {n}', 'share.custom': 'My level', 'share.daily': 'Daily puzzle {d}',
    'outfits.title': 'Outfits', 'outfits.stars': 'Stars collected: {n}', 'outfits.needStars': 'Need {n}', 'outfits.needStarsAria': '{n} more {n|star|stars}',
    'outfits.needDays': '{n} more days', 'outfits.none': 'No outfit', 'outfits.hint': 'Tap an unlocked outfit to wear it', 'outfits.hintAd': 'A locked outfit can be worn for a day by watching an ad',
    'outfit.scarf': 'Scarf', 'outfit.cap': 'Cap', 'outfit.bow': 'Bow', 'outfit.glasses': 'Glasses',
    'outfit.beanie': 'Beanie', 'outfit.crown': 'Crown', 'outfit.wizard': 'Wizard hat', 'outfit.star': 'Star',
    'outfit.flowers': 'Flower crown', 'outfit.headphones': 'Headphones', 'outfit.pirate': 'Pirate hat', 'outfit.cape': 'Hero cape', 'outfit.santa': 'Santa hat', 'outfit.astronaut': 'Astronaut',
    'settings.resetNote': 'Stars, streak days and outfits will be erased. Your editor levels stay.',
    'editor.title': 'Editor', 'editor.help': 'Draw with your finger. Add a fold line with the dot on the field edge between cells.',
    'editor.helpMouse': 'Draw with the mouse: pick a tile on the right and drag over the field. Add a fold line with the dot on the field edge between cells.',
    'editor.width': 'Width', 'editor.height': 'Height', 'editor.theme': 'Theme', 'editor.less': 'Less', 'editor.more': 'More',
    'editor.undo': 'Undo', 'editor.clear': 'Clear', 'editor.clearConfirm': 'Really clear?', 'editor.check': 'Check',
    'editor.play': 'Play', 'editor.share': 'Share', 'editor.save': 'Save', 'editor.saved': 'Saved',
    'editor.full': 'You already have 20 levels: delete one first', 'editor.dup': 'This level is already saved', 'editor.mine': 'My levels',
    'editor.none': 'Nothing yet', 'editor.open': 'Open', 'editor.delete': 'Delete', 'editor.deleteConfirm': 'Sure?',
    'editor.mineItem': 'Level {n}: {m} folds', 'editor.ok': 'Solvable in {n} {n|fold|folds}',
    'editor.noStart': 'No start', 'editor.noGoal': 'No goal', 'editor.pair': 'A pair is needed: start and goal of the second hero',
    'editor.portals': 'Two portals are needed', 'editor.noLines': 'Add at least one fold line', 'editor.unsolvable': 'It cannot be solved',
    'editor.already': 'The road is already done, nothing to fold', 'editor.tooBig': 'Too complex to check', 'editor.invalid': 'This level does not fit',
    'editor.stale': 'The level changed: check it again',
    'tile.start': 'Start', 'tile.goal': 'Goal', 'tile.path': 'Road', 'tile.bridge': 'Bridge', 'tile.obstacle': 'Obstacle',
    'tile.water': 'Water', 'tile.portal': 'Portal', 'tile.key': 'Key', 'tile.door': 'Door', 'tile.start2': 'Panda start',
    'tile.goal2': 'Panda goal', 'tile.erase': 'Eraser', 'tile.pin': 'Pin',
    'friend.title': 'Level from a friend', 'friend.info': 'Checked: solvable in {n} {n|fold|folds}', 'friend.play': 'Play',
    'link.bad': 'The link did not work: the level did not open', 'link.unsolvable': 'The level in this link cannot be solved',
    'link.already': 'In this link the road is already done', 'link.tooBig': 'The level in this link is too complex to check',
    'aria.menuOutfits': 'Outfits', 'aria.share': 'Share'
  };

  var dicts = { ru: ru, en: en };
  var lang = 'ru', listeners = [];

  // первый запуск: по navigator.languages (любой ru* -> ru), иначе en; env - для тестов
  function detect(env) {
    var nav = env || (typeof navigator !== 'undefined' ? navigator : {}), list = [], i;
    try {
      if (nav.languages && nav.languages.length) list = Array.prototype.slice.call(nav.languages);
      else if (nav.language) list = [nav.language];
    } catch (e) { list = []; }
    for (i = 0; i < list.length; i++) if (String(list[i]).toLowerCase().indexOf('ru') === 0) return 'ru';
    return 'en';
  }

  function t(key, params) {
    var s = dicts[lang][key];
    if (s === undefined) {
      s = ru[key];
      if (s === undefined) { try { console.warn('i18n: нет ключа ' + key); } catch (e) { /* ignore */ } return key; }
      try { console.warn('i18n: нет перевода ' + lang + ': ' + key); } catch (e2) { /* ignore */ }
    }
    if (params) {
      // множественное число: {n|сгиб|сгиба|сгибов} (три формы) или {n|fold|folds} (две формы)
      s = s.replace(/\{(\w+)((?:\|[^|}]*)+)\}/g, function (m, k, rest) {
        var f = rest.slice(1).split('|'), n = Math.abs(Number(params[k]));
        if (!isFinite(n)) return m;
        if (f.length < 3) return n === 1 ? f[0] : f[1];
        var d = n % 10, dd = n % 100;
        return (d === 1 && dd !== 11) ? f[0] : (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) ? f[1] : f[2];
      });
      s = s.replace(/\{(\w+)\}/g, function (m, k) { return params[k] !== undefined ? params[k] : m; });
    }
    return s;
  }

  function apply(root) {
    if (!root || !root.querySelectorAll) return;
    var i, n = root.querySelectorAll('[data-i18n]');
    for (i = 0; i < n.length; i++) n[i].textContent = t(n[i].getAttribute('data-i18n'));
    n = root.querySelectorAll('[data-i18n-aria]');
    for (i = 0; i < n.length; i++) n[i].setAttribute('aria-label', t(n[i].getAttribute('data-i18n-aria')));
  }

  function setLang(l, persist) {
    if (!dicts[l]) return lang;
    lang = l;
    try { document.documentElement.setAttribute('lang', l); } catch (e) { /* ignore */ }
    if (persist !== false) { try { FW.Storage.setSettings({ language: l }); } catch (e2) { /* ignore */ } }
    try { apply(document); } catch (e3) { /* ignore */ }
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](l); } catch (e4) { /* ignore */ } }
    return lang;
  }

  function init() {
    var saved = null;
    try { saved = FW.Storage.getSettings().language; } catch (e) { saved = null; }
    setLang(saved || detect(), false);
  }

  FW.I18n = {
    dicts: dicts, t: t, apply: apply, setLang: setLang, getLang: function () { return lang; },
    detect: detect, init: init, onChange: function (fn) { listeners.push(fn); }
  };
})(window.FW = window.FW || {});
