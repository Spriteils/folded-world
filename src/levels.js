// levels.js - данные уровней (формат: docs/RULES.md). Без DOM.
// Для каждого уровня выше записано решение, найденное вручную; решатель (src/solver.js) проверяет его.
// Напоминание: перенесённая клетка зеркалится (V: LEFT<->RIGHT, H: UP<->DOWN); клетка c ложится на 2k-1-c.
(function (FW) {
  'use strict';

  FW.Levels = [
    // L1 (4x3). Решение: V2 left (1 сгиб). Левая половина ложится на правую:
    // S (0,0) -> (3,0), ┐ (1,0) -> ┌ (2,0); после сгиба одна сплошная линия S-┌-│-└-G (5 клеток), висячих концов нет.
    // Ход V2 right тоже решает (G и └ уходят налево, ┘ и G дают ту же линию зеркально).
    { id: 1, world: 0, target: 1, hint: { axis: 'V', at: 2, side: 'left' },
      tip: 'tip.fold',
      lines: [{ axis: 'V', at: 2 }],
      map: [
        'S┐..',
        '..│.',
        '..└G'
      ] },

    // L2 (3x4). Решение: H2 top. Верхняя половина зеркалится вниз: S (0,0) -> (0,3), └ (0,1) -> ┌ (0,2).
    // После сгиба: S-┌-─-┐-G, одна непрерывная линия (5 клеток). H2 bottom тоже решает.
    { id: 2, world: 0, target: 1, hint: { axis: 'H', at: 2, side: 'top' },
      tip: 'tip.mirror',
      lines: [{ axis: 'H', at: 2 }],
      map: [
        'S..',
        '└..',
        '.─┐',
        '..G'
      ] },

    // L3 (5x3). Решение: V2 left. Движется только меньшая половина, поэтому V2 right недопустим.
    // После сгиба: S (3,0), ┌ (2,0) [из ┐], │ (2,1), └ (2,2), ─ (3,2), G (4,2) - одна линия из 6 клеток.
    { id: 3, world: 0, target: 1, hint: { axis: 'V', at: 2, side: 'left' },
      tip: 'tip.small',
      lines: [{ axis: 'V', at: 2 }],
      map: [
        'S┐..#',
        '..│..',
        '..└─G'
      ] },

    // L4 (4x4), две линии, 2 сгиба. Решение: V2 left, затем H2 top (или любой порядок/сторона по орбите).
    // Итог 2x2 (клетки (2,2),(3,2),(3,3)): S, ┐ (из ┘ в (3,1), отражён по H), G. Один сгиб не решает.
    { id: 4, world: 0, target: 2, hint: { axis: 'V', at: 2, side: 'left' },
      tip: 'tip.circle',
      lines: [{ axis: 'V', at: 2 }, { axis: 'H', at: 2 }],
      map: [
        '.#..',
        '.S.┘',
        '....',
        '..#G'
      ] },

    // L5 (4x4, target 2). Идея: три куска дороги на малом поле 4x4: два сгиба собирают путь в пять клеток.
    //   Решение: H1 top, V2 left. Оптимальных решений: 4.
    { id: 5, world: 0, target: 2, hint: { axis: 'V', at: 2, side: 'right' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }],
      map: [
        'G.└┘',
        '....',
        '#└┐.',
        '..S#'
      ] },

    // ======== Мир 1 (уровни 6-10): два сгиба ========
    // Первая пара уровней - без воды; вода с 8, мост с 10. Лишняя линия (приманка) - не больше одной на уровень.

    // L6 (4x5, target 2). Идея: поле 4x5: дорога слева сверху и камни; два сгиба собирают путь в четыре клетки.
    //   Решение: V1 left, H3 bottom. Оптимальных решений: 2.
    { id: 6, world: 1, target: 2, hint: { axis: 'H', at: 3, side: 'bottom' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 3 }, { axis: 'H', at: 4 }, { axis: 'V', at: 3 }],
      map: [
        'S.─┐',
        '│...',
        '│..#',
        '....',
        '##.G'
      ] },

    // L7 (5x4, target 2). Идея: поле 5x4: куски дороги и камни, ложные дорожки.
    //   Решение: H3 bottom, H1 top. Оптимальных решений: 4.
    { id: 7, world: 1, target: 2, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'V', at: 3 }, { axis: 'V', at: 4 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }],
      map: [
        'S#...',
        '└─.┌#',
        '└─.└┐',
        '..G.#'
      ] },

    // L8 (6x3, target 2). Идея: первое озеро: дорогу нельзя класть на воду.
    //   Решение: V2 left, V1 left. Оптимальных решений: 1.
    //   Ловушка воды: V4 right кладёт озеро (2 клетки справа внизу) на пустые клетки, где нужна дорога для решения; за 2 сгиба после этого не решить;
    //   без воды тот же сгиб решал бы уровень за 2.
    { id: 8, world: 1, target: 2, hint: { axis: 'V', at: 2, side: 'left' },
      tip: 'tip.water',
      lines: [{ axis: 'V', at: 2 }, { axis: 'V', at: 3 }, { axis: 'V', at: 4 }, { axis: 'H', at: 1 }],
      map: [
        '┌┐.│..',
        '│└.┘S#',
        'G...~~'
      ] },

    // L9 (4x6, target 2). Идея: вода топит дорогу, не клади на неё путь.
    //   Решение: H2 top, V2 left. Оптимальных решений: 4.
    //   Ловушки (после них за target не решить): H5 bottom, V3 right, H1 top, V1 left.
    { id: 9, world: 1, target: 2, hint: { axis: 'V', at: 2, side: 'left' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'H', at: 5 }, { axis: 'V', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }],
      map: [
        '.G..',
        '....',
        '.~..',
        '....',
        '..│S',
        '└┘..'
      ] },

    // L10 (5x5, target 2). Идея: мост поверх воды; лишние линии убраны.
    //   Решение: H2 top, V4 right. Оптимальных решений: 2.
    { id: 10, world: 1, target: 2, hint: { axis: 'H', at: 2, side: 'top' },
      tip: 'tip.bridge',
      lines: [{ axis: 'H', at: 2 }, { axis: 'H', at: 4 }, { axis: 'V', at: 4 }, { axis: 'H', at: 3 }, { axis: 'V', at: 2 }],
      map: [
        '.~..S',
        '.=┘..',
        'G~.#.',
        '..└└┐',
        '.....'
      ] },

    // ======== Мир 2 (уровни 11-15): три сгиба ========

    // L11 (5x5, target 2). Идея: первый портал: прыжок между двумя кругами заменяет длинную дорогу.
    //   Решение: H4 bottom, H2 top. Оптимальных решений: 5.
    { id: 11, world: 2, target: 2, hint: { axis: 'H', at: 2, side: 'top' },
      tip: 'tip.portal',
      lines: [{ axis: 'H', at: 4 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 3 }],
      map: [
        '.#..┌',
        'S.┌.┘',
        '..└..',
        'O#G..',
        '...O.'
      ] },

    // L12 (5x5, target 3). Идея: поле 5x5: дорога сверху и слева, пара камней как ложный путь.
    //   Решение: H1 top, V3 right, V2 right. Оптимальных решений: 6.
    { id: 12, world: 2, target: 3, hint: { axis: 'V', at: 3, side: 'right' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 4 }, { axis: 'V', at: 3 }, { axis: 'V', at: 1 }, { axis: 'H', at: 4 }],
      map: [
        'S┌┐..',
        '...##',
        '└..┐.',
        '┌..┘.',
        'G....'
      ] },

    // L13 (4x4, target 2). Идея: первая панда: два героя, каждому нужна своя дорога из трёх-четырёх клеток.
    //   Решение: V3 right, H3 bottom. Оптимальных решений: 2.
    { id: 13, world: 2, target: 2, hint: { axis: 'V', at: 3, side: 'right' },
      tip: 'tip.two',
      lines: [{ axis: 'V', at: 3 }, { axis: 'V', at: 1 }, { axis: 'H', at: 3 }, { axis: 'H', at: 2 }],
      map: [
        'G─.┌',
        's┐.S',
        '....',
        '.g#.'
      ] },

    // L14 (6x6, target 3). Идея: пустое поле с двумя обрывками дороги; лишняя линия убрана.
    //   Решение: V3 left, H3 bottom, H1 top. Оптимальных решений: 6.
    { id: 14, world: 2, target: 3, hint: { axis: 'V', at: 3, side: 'left' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 3 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }, { axis: 'V', at: 2 }],
      map: [
        '..┘...',
        '......',
        'G..└─.',
        '.─┐...',
        '......',
        '....S.'
      ] },

    // L15 (6x4, target 3). Идея: компактное поле 6x4: вода с мостом в углу, дорога героя и камень; пустых половин нет.
    //   Решение: V5 right, H3 bottom, V3 right. Оптимальных решений: 3.
    { id: 15, world: 2, target: 3, hint: { axis: 'H', at: 3, side: 'bottom' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 3 }],
      map: [
        'S..│..',
        '│.G│.#',
        '└~..~.',
        '.~┐.~='
      ] },

    // ======== Мир 3 (уровни 16-20): большие поля, 3-4 сгиба ========

    // L16 (3x6, target 3). Идея: узкое поле 3x6 сверху вниз: герой внизу, цель наверху, дороги по бокам.
    //   Решение: V2 right, H1 top, H2 top. Оптимальных решений: 3.
    { id: 16, world: 3, target: 3, hint: { axis: 'V', at: 2, side: 'right' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'H', at: 1 }],
      map: [
        '..G',
        '..│',
        '┌..',
        '┘..',
        'S.└',
        '.#.'
      ] },

    // L17 (5x5, target 3). Идея: квадрат 5x5, камни по углам; разные куски дороги.
    //   Решение: V4 right, H2 top, H2 bottom. Оптимальных решений: 9.
    { id: 17, world: 3, target: 3, hint: { axis: 'H', at: 4, side: 'bottom' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 1 }],
      map: [
        '│....',
        '┘...S',
        '.┌─..',
        '#....',
        '.┌G.#'
      ] },

    // L18 (6x6, target 4). Идея: «Рулон». Полоса G┘┐ стоит столбиком, старт в углу справа: три сгиба идут цепочкой
    //   (строки по очереди скатываются вниз), четвёртый, V4, независим. Решение: H1 top, H2 top, H1 top, V4 right.
    //   Ловушки: H3 top, H3 bottom, H4 bottom. Оптимальных решений: 4 (порядок цепочки менять нельзя).
    { id: 18, world: 3, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'H', at: 4 }, { axis: 'V', at: 4 }],
      map: [
        '##┌┐.S',
        '#~┌─..',
        '##.G..',
        '##.┘..',
        '##.┐..',
        '~#..#.'
      ] },

    // L19 (5x6, target 4). Идея: река поперёк поля: нужную дорогу складывают через воду.
    //   Решение: V4 right, V2 right, V1 left, H4 bottom. Оптимальных решений: 8.
    { id: 19, world: 3, target: 4, hint: { axis: 'V', at: 4, side: 'right' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'V', at: 4 }, { axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'H', at: 1 }],
      map: [
        '──...',
        '....G',
        '.....',
        '└....',
        '~~~~┌',
        '..S│.'
      ] },

    // L20 (6x4, target 4). Идея: широкое поле 6x4: дороги по всему полю, камни закрывают прямой путь.
    //   Решение: H1 top, H1 top, V1 left, V1 left. Оптимальных решений: 6.
    { id: 20, world: 3, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 3 }],
      map: [
        '....─.',
        '#─┘...',
        '.##┌.S',
        'G..┘..'
      ] },

    // ======== Мир 4 (уровни 21-30): булавки ========
    // Булавка не даёт двигать клетку: сгиб недопустим, если в движущейся части есть булавка; класть другую часть поверх
    // булавки можно. Булавка либо закрывает короткий путь (без неё хватило бы меньше сгибов), либо оставляет только
    // часть равноценных порядков (без неё оптимальных решений больше). Это проверяет tests/levels.test.js.

    // L21 (5x3, target 2). Идея: низкое поле 5x3 с булавкой: булавка не даёт сложить нужную клетку.
    //   Решение: V4 right, V1 left. Оптимальных решений: 2.
    { id: 21, world: 4, target: 2, hint: { axis: 'V', at: 1, side: 'left' },
      tip: 'tip.pin',
      lines: [{ axis: 'V', at: 2 }, { axis: 'V', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 4 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }],
      pins: [{ x: 3, y: 2 }],
      map: [
        'G.┐..',
        '#.└.S',
        '#..──'
      ] },

    // L22 (4x4, target 2). Идея: компактное поле 4x4, камни сверху и булавка; ничего лишнего.
    //   Решение: V2 right, H3 bottom. Оптимальных решений: 2.
    { id: 22, world: 4, target: 2, hint: { axis: 'H', at: 3, side: 'bottom' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 3 }, { axis: 'H', at: 2 }, { axis: 'V', at: 3 }],
      pins: [{ x: 1, y: 1 }],
      map: [
        'S##.',
        '│..│',
        '.└─┘',
        '.G..'
      ] },

    // L23 (6x4, target 3). Идея: забор из трёх булавок и широкое поле 6x4.
    //   Решение: H1 top, V2 left, V1 left. Оптимальных решений: 3.
    { id: 23, world: 4, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 2 }],
      pins: [{ x: 3, y: 1 }, { x: 3, y: 2 }, { x: 3, y: 3 }],
      map: [
        '....G.',
        '.┌....',
        '..│...',
        '..┘.─S'
      ] },

    // L24 (6x4, target 3). Идея: река вдоль правого края, цель за рекой; булавка.
    //   Решение: V4 right, V1 left, V1 left. Оптимальных решений: 3.
    { id: 24, world: 4, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 5 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }],
      pins: [{ x: 2, y: 1 }],
      map: [
        '....~.',
        '..┌┐~.',
        '....│G',
        'S..┘~.'
      ] },

    // L25 (6x4, target 3). Идея: поле 6x4 с булавками: булавка не даёт сложить нужную клетку.
    //   Решение: H1 top, H1 top, V2 left. Оптимальных решений: 3.
    { id: 25, world: 4, target: 3, hint: { axis: 'V', at: 2, side: 'left' },
      lines: [{ axis: 'V', at: 3 }, { axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 4 }],
      pins: [{ x: 3, y: 3 }, { x: 5, y: 2 }],
      map: [
        '.#┌..┐',
        '.─│.S.',
        '.│#...',
        'G...─┘'
      ] },

    // L26 (6x3, target 3). Идея: низкое поле 6x3 со стеной из камней и двумя булавками.
    //   Решение: V3 left, V2 right, H2 bottom. Оптимальных решений: 3.
    { id: 26, world: 4, target: 3, hint: { axis: 'H', at: 2, side: 'bottom' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'V', at: 3 }, { axis: 'V', at: 5 }, { axis: 'H', at: 2 }],
      pins: [{ x: 4, y: 0 }, { x: 4, y: 1 }],
      map: [
        '.G┌─..',
        '...#..',
        '..┐#─S'
      ] },

    // L27 (5x4, target 3). Идея: поле 5x4 с булавками и дорогами по краям.
    //   Решение: H3 bottom, V4 right, V2 right. Оптимальных решений: 3.
    { id: 27, world: 4, target: 3, hint: { axis: 'V', at: 4, side: 'right' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }, { axis: 'H', at: 2 }],
      pins: [{ x: 1, y: 1 }, { x: 1, y: 2 }],
      map: [
        '.┐..┌',
        '.│..S',
        '....#',
        '..G..'
      ] },

    // L28 (5x5, target 3). Идея: стена камней поперёк поля с одной щелью, две булавки.
    //   Решение: V4 right, H1 top, H2 top. Оптимальных решений: 3.
    { id: 28, world: 4, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'H', at: 2 }],
      pins: [{ x: 3, y: 3 }, { x: 3, y: 4 }],
      map: [
        '.....',
        '.┌┐..',
        '###.#',
        '.....',
        'S┘└.G'
      ] },

    // L29 (4x6, target 3). Идея: узкое высокое поле 4x6, стена камней делит его на две части.
    //   Решение: V2 left, H5 bottom, H3 bottom. Оптимальных решений: 3.
    { id: 29, world: 4, target: 3, hint: { axis: 'V', at: 2, side: 'left' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'H', at: 5 }, { axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }],
      pins: [{ x: 2, y: 1 }, { x: 2, y: 0 }],
      map: [
        '┌G.┐',
        '..#┘',
        '..#.',
        '..#S',
        '..#.',
        '│.#.'
      ] },

    // L30 (6x6, target 4). Идея: булавка запрещает часть сгибов.
    //   Решение: H1 top, H1 top, V5 right, V3 right. Оптимальных решений: 6.
    //   Ловушки (после них за target не решить): H2 top, V3 right, V2 left.
    { id: 30, world: 4, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'V', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 5 }],
      pins: [{ x: 2, y: 2 }, { x: 2, y: 4 }],
      map: [
        '.....┌',
        '..S...',
        '......',
        '.└┐...',
        '...└G.',
        '......'
      ] },

    // ======== Мир 5 (уровни 31-40): порталы, с 36 вместе с булавками ========
    // Два портала O связаны прыжком; дорога замыкается только через него (проверяет тест: если заменить порталы на
    // перекрёстки, за target сгибов уровень не решается). Остался один портал - он обычный перекрёсток.

    // L31 (5x4, target 2). Идея: первый портал: прыжок через стену камней и воду.
    //   Решение: H1 top, V4 right. Оптимальных решений: 2.
    { id: 31, world: 5, target: 2, hint: { axis: 'V', at: 4, side: 'right' },
      tip: 'tip.portal',
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 4 }, { axis: 'H', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 2 }],
      map: [
        'S─.#.',
        '..O#.',
        '##.#.',
        '~O─.G'
      ] },

    // L32 (5x5, target 2). Идея: порталы O перекидывают через разрыв.
    //   Решение: V4 right, H3 bottom. Оптимальных решений: 2.
    //   Ловушки (после них за target не решить): H1 top, V1 left.
    { id: 32, world: 5, target: 2, hint: { axis: 'V', at: 4, side: 'right' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 2 }],
      map: [
        'S─O..',
        '.###.',
        '..─.G',
        '.O...',
        '.#.##'
      ] },

    // L33 (6x4, target 3). Идея: поле 6x4 с порталами: прыжок вместо длинной дороги.
    //   Решение: V5 right, V1 left, V1 left. Оптимальных решений: 3.
    { id: 33, world: 5, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'V', at: 5 }, { axis: 'V', at: 1 }, { axis: 'V', at: 4 }],
      map: [
        '.┌.O.S',
        '.└....',
        'O..G.#',
        '.──.#.'
      ] },

    // L34 (4x6, target 3). Идея: высокое поле 4x6: порталы по разным углам, камни прикрывают путь героя.
    //   Решение: V3 right, H2 top, H3 bottom. Оптимальных решений: 6.
    { id: 34, world: 5, target: 3, hint: { axis: 'V', at: 3, side: 'right' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 3 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'H', at: 5 }, { axis: 'H', at: 4 }],
      map: [
        '#..S',
        'O...',
        '.G#.',
        '└┐..',
        '#...',
        '.O.┌'
      ] },

    // L35 (5x5, target 3). Идея: поле 5x5: порталы и два куска дороги, камни по краям.
    //   Решение: V1 left, H1 top, V3 right. Оптимальных решений: 6.
    { id: 35, world: 5, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'V', at: 4 }, { axis: 'V', at: 2 }, { axis: 'V', at: 3 }],
      map: [
        '#...S',
        '.└┘..',
        '#..O.',
        'O...#',
        '.└G..'
      ] },

    // L36 (6x6, target 3). Идея: порталы O перекидывают через разрыв; булавка запрещает часть сгибов; вода топит дорогу, не клади на неё путь.
    //   Решение: V1 left, H2 top, V4 right. Оптимальных решений: 6.
    //   Ловушки (после них за target не решить): H3 bottom, V2 left.
    { id: 36, world: 5, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 5 }, { axis: 'H', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 4 }],
      pins: [{ x: 3, y: 2 }],
      map: [
        '.~#O..',
        '.S─...',
        '...┐.~',
        '#....#',
        '#.┌┘##',
        'O.──.G'
      ] },

    // L37 (5x6, target 3). Идея: река поперёк поля, порталы перепрыгивают её; булавка.
    //   Решение: H1 top, H3 bottom, H1 top. Оптимальных решений: 3.
    { id: 37, world: 5, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 5 }, { axis: 'V', at: 2 }],
      pins: [{ x: 2, y: 3 }],
      map: [
        '....S',
        '.....',
        '.G...',
        '.│...',
        '~~~~O',
        'O....'
      ] },

    // L38 (6x5, target 4). Идея: стена с одной щелью, портал перепрыгивает её.
    //   Решение: V1 left, V4 right, V3 right, H1 top. Оптимальных решений: 12.
    { id: 38, world: 5, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'V', at: 4 }, { axis: 'V', at: 3 }, { axis: 'V', at: 5 }, { axis: 'H', at: 1 }],
      map: [
        '.S....',
        '..┌─..',
        'O...#.',
        '####.#',
        '..O..G'
      ] },

    // L39 (6x6, target 4). Идея: стена камней с одной щелью поперёк поля, порталы и булавка.
    //   Решение: H3 top, V5 right, V4 right, V2 right. Оптимальных решений: 4.
    { id: 39, world: 5, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 5 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }, { axis: 'V', at: 2 }, { axis: 'V', at: 5 }],
      pins: [{ x: 1, y: 3 }],
      map: [
        '....S.',
        '..──..',
        '.....O',
        '.G....',
        '###.##',
        '.O....'
      ] },

    // L40 (6x6, target 4). Идея: пустое поле 6x6, портал и булавка; финал мира.
    //   Решение: V1 left, H1 top, V2 left, H1 top. Оптимальных решений: 6.
    { id: 40, world: 5, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'V', at: 3 }, { axis: 'H', at: 2 }, { axis: 'V', at: 2 }],
      pins: [{ x: 3, y: 4 }],
      map: [
        '─.....',
        '......',
        '...S.O',
        '......',
        '└─....',
        '.G...O'
      ] },

    // ======== Мир 6 (уровни 41-50): ключ и дверь ========
    // Ключ K открывает дверь D: в дверь можно войти, только если маршрут до неё уже прошёл через ключ.
    // Маршрут может зайти за ключом в тупик и вернуться. Проверяет tests: без ключа (K -> перекрёсток) за target не решить,
    // без двери (D -> перекрёсток) либо меньше сгибов, либо больше оптимальных решений.

    // L41 (3x6, target 2). Идея: знакомство с ключом: герой стоит у двери, ключ сбоку.
    //   Решение: H4 bottom, V1 left. Оптимальных решений: 4.
    { id: 41, world: 6, target: 2, hint: { axis: 'V', at: 1, side: 'left' },
      tip: 'tip.key',
      lines: [{ axis: 'H', at: 4 }, { axis: 'V', at: 1 }, { axis: 'H', at: 5 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }],
      map: [
        'S.K',
        'D.┘',
        '...',
        '.#.',
        '...',
        'G..'
      ] },

    // L42 (4x5, target 2). Идея: второй уровень с ключом: простое поле 4x5, ключ сверху, дверь под героем.
    //   Решение: V2 left, H1 top. Оптимальных решений: 5.
    { id: 42, world: 6, target: 2, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }],
      map: [
        '..K.',
        '..──',
        '#S.#',
        '..D.',
        '..└G'
      ] },

    // L43 (5x4, target 3). Идея: ключ за рекой, дверь внизу.
    //   Решение: V4 right, V3 right, H1 top. Оптимальных решений: 3.
    { id: 43, world: 6, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 1 }, { axis: 'H', at: 2 }],
      map: [
        'S.┌┐.',
        '...#.',
        '├K~~~',
        'D─..G'
      ] },

    // L44 (6x4, target 3). Идея: стена камней, ключ и дверь по разные стороны.
    //   Решение: V1 left, H1 top, V4 right. Оптимальных решений: 6.
    { id: 44, world: 6, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 5 }, { axis: 'V', at: 4 }],
      map: [
        '.┐.S#.',
        '.└..#.',
        'G..│#.',
        'D.─┴.K'
      ] },

    // L45 (5x5, target 3). Идея: квадрат 5x5, ключ в углу, дверь у верхнего края.
    //   Решение: H1 top, H1 top, V3 right. Оптимальных решений: 3.
    { id: 45, world: 6, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 3 }, { axis: 'V', at: 4 }],
      map: [
        '.─D..',
        'K...┘',
        '.....',
        '.S.│.',
        '...G.'
      ] },

    // L46 (6x5, target 3). Идея: вода, ключ и дверь в разных углах; лишняя линия убрана.
    //   Решение: V1 left, H4 bottom, V2 left. Оптимальных решений: 3.
    { id: 46, world: 6, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 4 }],
      map: [
        'S....~',
        '‖~....',
        '.K..┌.',
        '....┘.',
        '.D~..G'
      ] },

    // L47 (5x5, target 3). Идея: квадрат 5x5, булавка у края, ключ в центре.
    //   Решение: H4 bottom, V3 right, H3 bottom. Оптимальных решений: 3.
    { id: 47, world: 6, target: 3, hint: { axis: 'V', at: 3, side: 'right' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 2 }, { axis: 'H', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }],
      pins: [{ x: 0, y: 2 }],
      map: [
        'G....',
        '│S...',
        '...K.',
        '.....',
        'D└..─'
      ] },

    // L48 (6x6, target 4). Идея: стена камней с дверью, ключ и портал.
    //   Решение: H5 bottom, H4 bottom, V5 right, V4 right. Оптимальных решений: 6.
    { id: 48, world: 6, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 5 }, { axis: 'V', at: 4 }, { axis: 'H', at: 4 }, { axis: 'V', at: 5 }],
      map: [
        '.S┬..K',
        '##D.##',
        '..O.─┐',
        '.G....',
        '......',
        'O.....'
      ] },

    // L49 (5x6, target 4). Идея: высокое поле 5x6: вода с мостом, ключ, дверь и булавка.
    //   Решение: H1 top, V1 left, V1 left, H2 top. Оптимальных решений: 6.
    { id: 49, world: 6, target: 4, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'H', at: 5 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }],
      pins: [{ x: 4, y: 3 }],
      map: [
        '~..G.',
        '....│',
        'S....',
        '...=┐',
        '.....',
        '...DK'
      ] },

    // L50 (6x6, target 4). Идея: ключ с порталом, финал мира.
    //   Решение: H1 top, V1 left, V4 right, H1 top. Оптимальных решений: 12.
    { id: 50, world: 6, target: 4, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 1 }, { axis: 'V', at: 5 }, { axis: 'H', at: 2 }],
      map: [
        'G┌┘.O.',
        '......',
        '..─D..',
        '......',
        '...S..',
        '..K┴.O'
      ] },

    // ======== Мир 7 (уровни 51-60): два героя ========
    // Вторая пара s (панда) и g: уровень решён, когда есть ОБА маршрута S-G и s-g. Дороги героев могут пересекаться.
    // Проверяет tests: без второй пары (s, g -> пустые клетки) либо меньше сгибов, либо оптимальных решений минимум вдвое больше.

    // L51 (5x4, target 2). Идея: два героя, у каждого своя пара; первое знакомство.
    //   Решение: V2 left, H3 bottom. Оптимальных решений: 2.
    { id: 51, world: 7, target: 2, hint: { axis: 'V', at: 2, side: 'left' },
      tip: 'tip.two',
      lines: [{ axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 4 }],
      map: [
        'S...┐',
        '..┌s│',
        '.....',
        'Gg..┐'
      ] },

    // L52 (5x4, target 2). Идея: два героя по обе стороны стены камней, у каждого своя дорога.
    //   Решение: V4 right, V1 left. Оптимальных решений: 2.
    { id: 52, world: 7, target: 2, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }],
      map: [
        '.Ss.┌',
        '┘.┐.g',
        '##│#│',
        '..G.┘'
      ] },

    // L53 (6x4, target 3). Идея: дороги героев пересекаются крестом.
    //   Решение: H1 top, V1 left, V1 left. Оптимальных решений: 3.
    { id: 53, world: 7, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 5 }],
      map: [
        '.....┘',
        '...S─.',
        '┌..s.│',
        '.g...G'
      ] },

    // L54 (5x5, target 3). Идея: два героя за общей стеной.
    //   Решение: V4 right, H1 top, V1 left. Оптимальных решений: 6.
    { id: 54, world: 7, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 2 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }],
      map: [
        '.#└S.',
        '##...',
        '.┌┘..',
        'G.g.s',
        '.#└#└'
      ] },

    // L55 (4x6, target 3). Идея: узкое поле 4x6, стена камней.
    //   Решение: H2 top, H1 top, V1 left. Оптимальных решений: 3.
    { id: 55, world: 7, target: 3, hint: { axis: 'H', at: 2, side: 'top' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }, { axis: 'H', at: 4 }],
      map: [
        '....',
        '.┌.g',
        '....',
        '..G.',
        '│##│',
        'S.s┘'
      ] },

    // L56 (6x5, target 3). Идея: река с булавкой, два героя.
    //   Решение: V4 right, H4 bottom, V2 left. Оптимальных решений: 6.
    { id: 56, world: 7, target: 3, hint: { axis: 'V', at: 4, side: 'right' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 5 }, { axis: 'V', at: 3 }],
      pins: [{ x: 2, y: 1 }],
      map: [
        '..~g.│',
        's.~┘.┘',
        '..┌S..',
        '..~─..',
        '.┐~.G.'
      ] },

    // L57 (5x6, target 3). Идея: высокое поле 5x6, вода и мост, два героя.
    //   Решение: V4 right, V1 left, H3 top. Оптимальных решений: 12.
    { id: 57, world: 7, target: 3, hint: { axis: 'H', at: 3, side: 'bottom' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'H', at: 5 }, { axis: 'V', at: 3 }],
      map: [
        's┐G..',
        '.~.‖.',
        '...└.',
        '..~.S',
        '.│...',
        '.┘..g'
      ] },

    // L58 (5x6, target 4). Идея: вода и мост, булавка и два героя на высоком поле 5x6.
    //   Решение: V1 left, H4 bottom, V2 left, H1 top. Оптимальных решений: 8.
    { id: 58, world: 7, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 1 }, { axis: 'V', at: 3 }, { axis: 'H', at: 4 }, { axis: 'H', at: 1 }],
      pins: [{ x: 3, y: 2 }],
      map: [
        'g└.└.',
        '.....',
        '│.~~‖',
        '└....',
        '.s.S.',
        '.G..~'
      ] },

    // L59 (6x6, target 4). Идея: общий ключ: лиса берёт ключ, дверь на дороге панды открывается для неё; обе дороги собираются сгибами.
    //   Решение: H1 top, H1 top, V1 left, V1 left (лиса идёт первой, панда ждёт). Оптимальных решений: 6.
    { id: 59, world: 7, target: 4, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }],
      map: [
        '.│.┐..',
        '.┘..#.',
        'S.....',
        '..#│┌G',
        '...K┘.',
        's..Dg.'
      ] },

    // L60 (6x6, target 4). Идея: два героя и портал за стеной.
    //   Решение: V5 right, V3 right, V2 right, H1 top. Оптимальных решений: 4.
    { id: 60, world: 7, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 4 }, { axis: 'V', at: 3 }, { axis: 'V', at: 5 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }],
      map: [
        's.....',
        '....O.',
        '#####.',
        'gG....',
        '..O...',
        '│....S'
      ] },

    // ======== Мир 8 (уровни 61-70): подводный риф ========
    // L61 (5x5, target 3). Идея: вода как ров: сложить так, чтобы дороги по обе стороны сошлись.
    //   Решение: V4 right, H2 top, V1 left. Оптимальных решений: 12.
    { id: 61, world: 8, target: 3, hint: { axis: 'V', at: 4, side: 'right' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 4 }, { axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 3 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }],
      map: [
        '.~..G',
        '.....',
        '.~.│.',
        '#└┘.│',
        'S.─.└'
      ] },
    // L62 (5x4, target 3). Идея: водяные клетки по краю, дорога прячется за кусками.
    //   Решение: V2 left, H3 bottom, H2 bottom. Оптимальных решений: 3.
    { id: 62, world: 8, target: 3, hint: { axis: 'H', at: 3, side: 'bottom' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'V', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 3 }],
      map: [
        '.~.G┐',
        '┌#..│',
        '└..─┘',
        'S~..~'
      ] },
    // L63 (4x6, target 3). Идея: мост через воду, сгиб ставит его на нужное место.
    //   Решение: V3 right, H5 bottom, H1 top. Оптимальных решений: 6.
    { id: 63, world: 8, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 3 }, { axis: 'H', at: 5 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }],
      map: [
        '┌┘.S',
        '##..',
        '~~‖.',
        '#..│',
        '~...',
        '.G┐.'
      ] },
    // L64 (6x6, target 3). Идея: портал и камни: прыжок экономит сгиб.
    //   Решение: V2 left, H4 bottom, V3 right. Оптимальных решений: 6.
    { id: 64, world: 8, target: 3, hint: { axis: 'H', at: 4, side: 'bottom' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'V', at: 5 }],
      map: [
        'G#...O',
        '.#.#..',
        '.S..#.',
        'O.┌.#.',
        '──│.┌┐',
        '.──..#'
      ] },
    // L65 (6x4, target 3). Идея: мост и вода, сложить дорогу к финишу поверх воды.
    //   Решение: V5 right, H1 top, V4 right. Оптимальных решений: 3.
    { id: 65, world: 8, target: 3, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'V', at: 1 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 4 }],
      map: [
        '..G..~',
        '...~┌┐',
        '.┌┘#..',
        '.└=..S'
      ] },
    // L66 (5x6, target 4). Идея: портал рядом с водой, ловушка первого сгиба.
    //   Решение: H1 top, H2 top, V1 left, V1 left. Оптимальных решений: 12.
    { id: 66, world: 8, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }],
      map: [
        '┐..#G',
        '│..~.',
        '.#.#.',
        '..#.O',
        '#....',
        'S┌┐O.'
      ] },
    // L67 (6x6, target 4). Идея: портал, мост и вода вместе.
    //   Решение: V1 left, V4 right, H1 top, H1 top. Оптимальных решений: 12.
    { id: 67, world: 8, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 5 }, { axis: 'V', at: 2 }, { axis: 'V', at: 5 }, { axis: 'H', at: 1 }, { axis: 'V', at: 4 }],
      map: [
        'S...#┌',
        '..=.#└',
        '..~O#~',
        '#.~┌─.',
        '~─┘#..',
        '#..G.O'
      ] },
    // L68 (6x5, target 4). Идея: портал в углах, вода в центре.
    //   Решение: V5 right, V4 right, H4 bottom, H3 bottom. Оптимальных решений: 6.
    { id: 68, world: 8, target: 4, hint: { axis: 'H', at: 4, side: 'bottom' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'V', at: 5 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'H', at: 2 }, { axis: 'H', at: 3 }],
      map: [
        '#.O..G',
        'O.#...',
        '..~.#~',
        '┌─...#',
        'S...#.'
      ] },
    // L69 (6x6, target 4). Идея: мост и портал, ловушка воды.
    //   Решение: V5 right, H1 top, V4 right, H4 bottom. Оптимальных решений: 12.
    { id: 69, world: 8, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'H', at: 1 }, { axis: 'V', at: 4 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'H', at: 5 }],
      map: [
        'G..─┘.',
        '..#.#.',
        'O#...O',
        '~..~‖.',
        '.#....',
        '##.S└┐'
      ] },
    // L70 (5x6, target 4). Идея: финал рифа: портал и вода, четыре сгиба.
    //   Решение: V4 right, H1 top, H4 bottom, H3 bottom. Оптимальных решений: 12.
    { id: 70, world: 8, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'H', at: 4 }, { axis: 'V', at: 2 }, { axis: 'H', at: 2 }, { axis: 'V', at: 4 }, { axis: 'H', at: 1 }, { axis: 'H', at: 5 }],
      map: [
        '.#..S',
        '.#O..',
        'O##.┌',
        '─┘..└',
        '.....',
        'G.#~.'
      ] },

    // ======== Мир 9 (уровни 71-80): вулкан ========
    // L71 (4x5, target 3). Идея: первая булавка у вулкана: часть дороги нельзя двигать.
    //   Решение: H4 bottom, V2 left, H1 top. Оптимальных решений: 6.
    { id: 71, world: 9, target: 3, hint: { axis: 'V', at: 2, side: 'left' },
      lines: [{ axis: 'V', at: 3 }, { axis: 'H', at: 4 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }],
      pins: [{ x: 2, y: 2 }],
      map: [
        'G─..',
        '...┌',
        '..#│',
        '.##.',
        '...S'
      ] },
    // L72 (5x5, target 3). Идея: ключ и дверь: сначала ключ, потом финиш; в середине поля отдельные куски дороги.
    //   Решение: V3 right, H4 bottom, H3 bottom. Оптимальных решений: 3.
    { id: 72, world: 9, target: 3, hint: { axis: 'H', at: 4, side: 'bottom' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'V', at: 3 }, { axis: 'H', at: 4 }, { axis: 'V', at: 1 }],
      map: [
        'K..S─',
        'D....',
        '.#.│#',
        '.──#.',
        'G...#'
      ] },
    // L73 (6x4, target 3). Идея: булавка и вода-лава: складывать мимо булавки.
    //   Решение: V5 right, V4 right, H2 top. Оптимальных решений: 3.
    { id: 73, world: 9, target: 3, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }, { axis: 'V', at: 5 }, { axis: 'V', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 2 }],
      pins: [{ x: 2, y: 3 }],
      map: [
        '└┐...G',
        '...#.~',
        '#.S│┐.',
        '##└.┘┘'
      ] },
    // L74 (4x6, target 3). Идея: дверь на пути, ключ в другом конце карты.
    //   Решение: H1 top, H1 top, H2 bottom. Оптимальных решений: 9.
    { id: 74, world: 9, target: 3, hint: { axis: 'H', at: 4, side: 'bottom' },
      lines: [{ axis: 'H', at: 5 }, { axis: 'H', at: 2 }, { axis: 'V', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'V', at: 1 }],
      pins: [{ x: 1, y: 2 }],
      map: [
        '..S#',
        '...#',
        '#..├',
        'GD..',
        '..┐.',
        '#K─┘'
      ] },
    // L75 (5x6, target 3). Идея: ключ за водой: сложить так, чтобы дотянуться.
    //   Решение: V1 left, H5 bottom, H3 bottom. Оптимальных решений: 3.
    { id: 75, world: 9, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 3 }, { axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'H', at: 5 }],
      map: [
        '┘~DG.',
        '....#',
        '#└#.#',
        '..#..',
        'K....',
        '.└S~~'
      ] },
    // L76 (6x5, target 4). Идея: булавка охраняет ключ, дверь рядом с финишем.
    //   Решение: H4 bottom, H3 bottom, V5 right, V3 right. Оптимальных решений: 6.
    { id: 76, world: 9, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'V', at: 3 }, { axis: 'V', at: 5 }],
      pins: [{ x: 0, y: 2 }],
      map: [
        'S.G┐.┌',
        '├D.┘..',
        '..#...',
        '..##.#',
        'K#....'
      ] },
    // L77 (5x5, target 4). Идея: две булавки: ходы по ним закрыты.
    //   Решение: V4 right, H1 top, H3 bottom, V2 right. Оптимальных решений: 12.
    { id: 77, world: 9, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 4 }, { axis: 'H', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 3 }, { axis: 'V', at: 2 }],
      pins: [{ x: 1, y: 2 }, { x: 0, y: 2 }],
      map: [
        '.G..┘',
        '.....',
        '#.│#.',
        '┐.┘#.',
        '└S.#.'
      ] },
    // L78 (6x6, target 4). Идея: ключ, дверь и булавка: правильный порядок сгибов.
    //   Решение: H1 top, V5 right, V1 left, H1 top. Оптимальных решений: 12.
    { id: 78, world: 9, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 5 }, { axis: 'V', at: 1 }, { axis: 'V', at: 3 }, { axis: 'V', at: 4 }, { axis: 'H', at: 2 }],
      pins: [{ x: 4, y: 5 }],
      map: [
        'S.#.│.',
        '└─#.┘.',
        '....#┐',
        '┤.K.#┘',
        'D.──.G',
        '##.~─┘'
      ] },
    // L79 (6x5, target 4). Идея: две булавки и дверь, ловушка первого сгиба.
    //   Решение: V5 right, H1 top, V1 left, V1 left. Оптимальных решений: 12.
    { id: 79, world: 9, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }],
      pins: [{ x: 3, y: 1 }, { x: 2, y: 3 }],
      map: [
        '.│#S└┘',
        '.└....',
        'K..┴.┌',
        '#..#D.',
        '##.G┘.'
      ] },
    // L80 (6x6, target 4). Идея: финал вулкана: ключ, дверь и булавка.
    //   Решение: V5 right, H1 top, V1 left, H1 top. Оптимальных решений: 12.
    { id: 80, world: 9, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 4 }, { axis: 'V', at: 5 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 3 }, { axis: 'H', at: 2 }],
      pins: [{ x: 3, y: 2 }],
      map: [
        '.S##..',
        '─┐~...',
        '..#.#.',
        '.├K#..',
        'D.──.G',
        '.....#'
      ] },

    // ======== Мир 10 (уровни 81-90): сад сакуры ========
    // L81 (4x5, target 3). Идея: два героя в саду: обе дороги надо свести к двум финишам.
    //   Решение: V3 right, H1 top, H1 top. Оптимальных решений: 3.
    { id: 81, world: 10, target: 3, hint: { axis: 'V', at: 3, side: 'right' },
      lines: [{ axis: 'H', at: 4 }, { axis: 'H', at: 2 }, { axis: 'V', at: 3 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }],
      map: [
        'Gs.┌',
        '..#.',
        '...#',
        '│#┌g',
        '└─│S'
      ] },
    // L82 (5x5, target 3). Идея: общий ключ: один герой открывает дверь другому.
    //   Решение: H2 top, V1 left, V1 left. Оптимальных решений: 3.
    { id: 82, world: 10, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'H', at: 2 }, { axis: 'V', at: 1 }, { axis: 'V', at: 4 }, { axis: 'V', at: 2 }],
      map: [
        's..Dg',
        '.┐G┐#',
        '.└.K#',
        '....┐',
        '#..#S'
      ] },
    // L83 (6x4, target 3). Идея: два героя и портал: прыжок для одного из них.
    //   Решение: V5 right, V1 left, H3 bottom. Оптимальных решений: 6.
    { id: 83, world: 10, target: 3, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 4 }],
      map: [
        'O.Sg#┌',
        '.##.#│',
        '..OG..',
        '─┘...s'
      ] },
    // L84 (4x6, target 3). Идея: ключ одного героя открывает дорогу второму; на старте ни один герой не соединён с целью.
    //   Решение: H1 top, V3 right, H1 top. Оптимальных решений: 3.
    { id: 84, world: 10, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 5 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }, { axis: 'V', at: 3 }, { axis: 'H', at: 2 }],
      map: [
        '#g.#',
        '─┘##',
        '....',
        'sDG.',
        'S.│.',
        '└─.K'
      ] },
    // L85 (5x6, target 3). Идея: портал разводит героев, сгибы сводят их.
    //   Решение: V4 right, H4 bottom, H3 bottom. Оптимальных решений: 3.
    { id: 85, world: 10, target: 3, hint: { axis: 'H', at: 4, side: 'bottom' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'V', at: 4 }, { axis: 'H', at: 4 }, { axis: 'V', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 2 }],
      map: [
        'O..O.',
        'S┌g.G',
        '...┌┘',
        '..#.#',
        '#s...',
        '.└─##'
      ] },
    // L86 (6x5, target 4). Идея: булавка держит дорогу одного героя.
    //   Решение: V5 right, H1 top, H2 top, V4 right. Оптимальных решений: 6.
    { id: 86, world: 10, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'H', at: 3 }, { axis: 'H', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 2 }, { axis: 'V', at: 4 }],
      pins: [{ x: 0, y: 3 }],
      map: [
        '#Ss...',
        '.....g',
        '┌┘└┘##',
        '└#G#..',
        '.─....'
      ] },
    // L87 (6x6, target 4). Идея: общий ключ на большом поле, дверь на дороге второго героя.
    //   Решение: H1 top, V4 right, H4 bottom, H3 bottom. Оптимальных решений: 12.
    { id: 87, world: 10, target: 4, hint: { axis: 'V', at: 4, side: 'right' },
      lines: [{ axis: 'H', at: 1 }, { axis: 'H', at: 2 }, { axis: 'V', at: 5 }, { axis: 'H', at: 4 }, { axis: 'V', at: 4 }, { axis: 'H', at: 5 }, { axis: 'V', at: 2 }],
      map: [
        '.s.#..',
        'D.#.#.',
        'g.G──.',
        '.S└┐#.',
        '┐└.#..',
        '┘.─#.K'
      ] },
    // L88 (6x5, target 3). Идея: два героя, портал на краю поля.
    //   Решение: H1 top, V5 right, V1 left. Оптимальных решений: 6.
    { id: 88, world: 10, target: 3, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 5 }, { axis: 'V', at: 1 }, { axis: 'V', at: 3 }],
      map: [
        '└─...#',
        '..─s##',
        'g.└┐#.',
        '#....O',
        'S.O.G.'
      ] },
    // L89 (5x6, target 4). Идея: булавка и два героя: ходы по булавке закрыты, на старте дороги разорваны.
    //   Решение: H1 top, H1 top, V1 left, H2 bottom. Оптимальных решений: 12.
    { id: 89, world: 10, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 3 }, { axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 4 }, { axis: 'H', at: 4 }],
      pins: [{ x: 2, y: 3 }],
      map: [
        'S...#',
        '...┌.',
        '┘.─┘┌',
        'g...│',
        '┘..#.',
        '..sG.'
      ] },
    // L90 (6x6, target 4). Идея: финал сада: два героя и порталы, герои и порталы разнесены по полю.
    //   Решение: V1 left, V1 left, H2 top, H1 top. Оптимальных решений: 6.
    { id: 90, world: 10, target: 4, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'H', at: 2 }],
      map: [
        '.#..O.',
        '......',
        '└─.──s',
        '......',
        'O..#G│',
        '..S.#g'
      ] },

    // ======== Мир 11 (уровни 91-100): карамельная страна ========
    // L91 (5x5, target 3). Идея: ключ, дверь и булавка: карамельная смесь.
    //   Решение: H4 bottom, H3 bottom, V3 right. Оптимальных решений: 3.
    { id: 91, world: 11, target: 3, hint: { axis: 'V', at: 3, side: 'right' },
      lines: [{ axis: 'H', at: 3 }, { axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 4 }, { axis: 'V', at: 4 }, { axis: 'V', at: 3 }],
      pins: [{ x: 1, y: 2 }],
      map: [
        '..#..',
        'G│.SD',
        '.└..┘',
        '#.──#',
        '.#.K.'
      ] },
    // L92 (4x6, target 3). Идея: два героя и булавка на малом поле.
    //   Решение: H5 bottom, H1 top, V2 right. Оптимальных решений: 6.
    { id: 92, world: 11, target: 3, hint: { axis: 'V', at: 2, side: 'right' },
      lines: [{ axis: 'H', at: 5 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }, { axis: 'H', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 2 }],
      pins: [{ x: 1, y: 4 }],
      map: [
        '..G┘',
        '#..#',
        's.S│',
        '#│└┘',
        '┘..#',
        '..g.'
      ] },
    // L93 (6x4, target 3). Идея: портал и вода-ловушка: первый сгиб заманивает в тупик.
    //   Решение: V1 left, V1 left, H1 top. Оптимальных решений: 3.
    { id: 93, world: 11, target: 3, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 2 }],
      map: [
        '..~└┐G',
        '.#..#.',
        '.#~#~O',
        'S..O..'
      ] },
    // L94 (5x6, target 4). Идея: общий ключ: дверь на дороге второго героя, на старте ни один герой не соединён.
    //   Решение: H1 top, H4 bottom, V1 left, V1 left. Оптимальных решений: 12.
    { id: 94, world: 11, target: 4, hint: { axis: 'H', at: 1, side: 'top' },
      lines: [{ axis: 'H', at: 4 }, { axis: 'H', at: 1 }, { axis: 'H', at: 5 }, { axis: 'V', at: 4 }, { axis: 'V', at: 2 }, { axis: 'V', at: 1 }],
      map: [
        '#.└G.',
        '.┐..g',
        '││..│',
        '.K.┐D',
        '..#S.',
        '....s'
      ] },
    // L95 (6x6, target 4). Идея: портал и мост через сироп.
    //   Решение: V1 left, V1 left, H1 top, H4 bottom. Оптимальных решений: 12.
    { id: 95, world: 11, target: 4, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 5 }],
      map: [
        '..S─┘~',
        '.....~',
        '‖~~##.',
        'O┌┐.G#',
        '##.#..',
        '....O.'
      ] },
    // L96 (6x5, target 4). Идея: два героя и портал: порталы ведут не туда.
    //   Решение: H1 top, V5 right, H3 bottom, V4 right. Оптимальных решений: 12.
    { id: 96, world: 11, target: 4, hint: { axis: 'V', at: 5, side: 'right' },
      lines: [{ axis: 'H', at: 2 }, { axis: 'H', at: 1 }, { axis: 'H', at: 3 }, { axis: 'V', at: 1 }, { axis: 'V', at: 5 }, { axis: 'H', at: 4 }, { axis: 'V', at: 4 }],
      map: [
        's....#',
        '.##└┐.',
        '└g#..O',
        'G.#...',
        '.O.S..'
      ] },
    // L97 (6x5, target 4). Идея: булавка держит дорогу, герои идут навстречу.
    //   Решение: V1 left, H1 top, V1 left, V2 left. Оптимальных решений: 4.
    { id: 97, world: 11, target: 4, hint: { axis: 'V', at: 1, side: 'left' },
      lines: [{ axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 5 }, { axis: 'V', at: 4 }, { axis: 'H', at: 1 }, { axis: 'V', at: 2 }],
      pins: [{ x: 4, y: 3 }],
      map: [
        '│#.s..',
        '┘#..┐.',
        'S..g┘.',
        '│└┘##G',
        '#.└─┘.'
      ] },
    // L98 (5x6, target 4). Идея: мост и два героя.
    //   Решение: H1 top, V1 left, V1 left, H4 bottom. Оптимальных решений: 12.
    { id: 98, world: 11, target: 4, hint: { axis: 'H', at: 5, side: 'bottom' },
      lines: [{ axis: 'V', at: 2 }, { axis: 'H', at: 1 }, { axis: 'V', at: 1 }, { axis: 'V', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 2 }, { axis: 'H', at: 5 }],
      map: [
        '#..S┘',
        '..#..',
        '┌..g‖',
        's..#│',
        '..~G.',
        '##..┐'
      ] },
    // L99 (6x6, target 4). Идея: общий ключ в большом поле, дверь прячет финиш.
    //   Решение: V5 right, H5 bottom, H4 bottom, V3 right. Оптимальных решений: 6.
    { id: 99, world: 11, target: 4, hint: { axis: 'H', at: 5, side: 'bottom' },
      lines: [{ axis: 'V', at: 5 }, { axis: 'H', at: 5 }, { axis: 'V', at: 1 }, { axis: 'H', at: 4 }, { axis: 'V', at: 4 }, { axis: 'V', at: 3 }, { axis: 'H', at: 2 }],
      map: [
        '..S..K',
        'sG┐#.│',
        'D~└┘..',
        '.##..#',
        '...~#.',
        'g..#..'
      ] },
    // L100 (6x6, target 4). Идея: финал игры: два героя, общий ключ и дверь, обе дороги замыкаются последним сгибом.
    //   Решение: H5 bottom, H4 bottom, V4 right, V3 right. Оптимальных решений: 6.
    { id: 100, world: 11, target: 4, hint: { axis: 'H', at: 5, side: 'bottom' },
      lines: [{ axis: 'H', at: 5 }, { axis: 'V', at: 3 }, { axis: 'H', at: 4 }, { axis: 'H', at: 3 }, { axis: 'H', at: 2 }, { axis: 'V', at: 4 }],
      map: [
        '└.G.─┐',
        'sDg──.',
        '.┌.K─.',
        '....#.',
        '│.──..',
        '─S#─.#'
      ] }
  ];
})(window.FW = window.FW || {});
