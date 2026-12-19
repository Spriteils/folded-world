// Данные тем миров (только данные, без логики). FW.Themes[world].
// Правила читаемости во всех мирах: дорожка заметно светлее земли, вода синяя/бирюзовая/фиолетово-синяя,
// препятствие объёмное (тень + два тона + блик). Старт/финиш/персонаж не зависят от темы.
(function (FW) {
  'use strict';

  // island: 7 тонов граней клина, grass - кайма сверху, shadow - rgb тени на "земле"
  // water: style waves|oasis|floes|sparkle; shore - кромка у берега
  // obstacle: style rock|iceblock|mushroom, c - цвета [тёмный, светлый, блик, тень]
  // decor: [{k: тип, w: вес, c: цвета}], decorChance - доля пустых клеток с декором (%)
  // ui: bg - три стопа фона, bar - шапка/низ, accent/accentBorder - кнопки, tip/tipBorder - подсказка, card - карточка мира
  var Themes = [
    { // 0 Зелёный остров
      name: 'Зелёный остров',
      ground: ['#8fd16d', '#86c963'], seam: 'rgba(40,80,20,0.05)',
      road: ['#c7a064', '#efd9a4'], roadGlow: null,
      paper: '#f6ebd0', paperThick: '#c9b283', paperEdge: 'rgba(255,255,255,0.9)',
      island: { tones: ['#94653b', '#7b4f2d', '#8a5c35', '#6b4326', '#94653b', '#7b4f2d', '#6b4326'], grass: '#62ad4c', shadow: '20,45,25', kind: 'roots', accent: '#7bd88f' },
      water: { style: 'waves', fill: '#4ba6e0', wave: 'rgba(255,255,255,0.55)', shore: 'rgba(15,65,115,0.40)', extra: null },
      obstacle: { style: 'rock', c: ['#8f979f', '#a7aeb5', 'rgba(255,255,255,0.35)', 'rgba(0,0,0,0.18)'] },
      foldLine: { cut: '#4e2f12', edge: 'rgba(255,244,210,0.85)', glow: 'rgba(255,224,110,0.6)' },
      confetti: ['#ff5d73', '#ffd23f', '#4fc3f7', '#7bd88f', '#ff9a3c', '#ffffff'],
      decorChance: 35,
      music: { root: 60, scale: [0, 2, 4, 7, 9], bpm: 76, timbre: 'triangle', prog: [0, 3, 4, 2], cutoff: 2600 },
      decor: [
        { k: 'tree', w: 1, c: ['#7a5230', '#4a9440', '#5eac4f'] },
        { k: 'bush', w: 1, c: ['#4f9a46', '#62b152'] },
        { k: 'flowers', w: 1, c: ['#ffd0e0', '#fff3a0', '#ffffff'] },
        { k: 'house', nb: 1, w: 1, c: ['#f2e1c0', '#c8553d', '#7a5230'] },
        { k: 'tuft', w: 1, c: ['#5ea64c'] }
      ],
      ui: {
        bg: ['#bfe3a2', '#8cc78a', '#6aa57a'], bar: 'rgba(255,250,235,0.72)', barLine: 'rgba(120,90,40,0.18)',
        accent: '#fff3d6', accentBorder: '#b98a4a', ink: '#5a3a18', tip: '#fffbe8', tipBorder: '#d9b46a',
        card: ['#fff6dc', '#d6efb8']
      }
    },
    { // 1 Пустыня
      name: 'Пустыня',
      ground: ['#dcae62', '#d3a459'], seam: 'rgba(90,50,10,0.07)',
      road: ['#a98a5c', '#fbf4e4'], roadGlow: null,
      paper: '#f7ebcf', paperThick: '#cfae78', paperEdge: 'rgba(255,255,255,0.9)',
      island: { tones: ['#c98a52', '#b57443', '#bf7f4a', '#a26238', '#c98a52', '#b57443', '#a26238'], grass: '#e6bf72', shadow: '80,45,10', kind: 'sand', accent: '#e6bf72' },
      water: { style: 'oasis', fill: '#22b5c4', wave: 'rgba(255,255,255,0.6)', shore: 'rgba(30,110,70,0.5)', extra: '#3f9a4f' },
      obstacle: { style: 'rock', c: ['#b4573b', '#d17a55', 'rgba(255,225,190,0.4)', 'rgba(60,20,0,0.22)'] },
      foldLine: { cut: '#4e2f12', edge: 'rgba(255,244,210,0.85)', glow: 'rgba(255,240,150,0.6)' },
      decorChance: 33,
      confetti: ['#e8734a', '#ffd23f', '#2fb5c4', '#fff3d0', '#c0392b', '#f2a65a'],
      music: { root: 62, scale: [0, 1, 4, 5, 7, 8, 10], bpm: 84, timbre: 'triangle', prog: [0, 2, 3, 0], cutoff: 1800 },
      decor: [
        { k: 'cactus', w: 3, c: ['#4f8f4a', '#6fb25c', '#f2a0b8'] },
        { k: 'pebbles', w: 2, c: ['#b39368', '#cdb088'] },
        { k: 'ruin', nb: 1, w: 2, c: ['#e9dcc0', '#b9a47c'] },
        { k: 'shard', w: 1, c: ['#c0663f', '#e58a5e'] },
        { k: 'tuft', w: 1, c: ['#a98a3c'] }
      ],
      ui: {
        bg: ['#f2d79b', '#dcae62', '#c28a48'], bar: 'rgba(255,242,208,0.78)', barLine: 'rgba(130,80,20,0.22)',
        accent: '#ffe9b8', accentBorder: '#b9803a', ink: '#5a3410', tip: '#fff4d2', tipBorder: '#d6a24e',
        card: ['#fff1cf', '#f0c77d']
      }
    },
    { // 2 Ледяной остров
      name: 'Ледяной остров',
      ground: ['#a9cbe3', '#9fc2dc'], seam: 'rgba(20,50,90,0.07)',
      road: ['#7497b5', '#f8fcff'], roadGlow: null,
      paper: '#f1f8fc', paperThick: '#b4cde0', paperEdge: 'rgba(255,255,255,0.95)',
      island: { tones: ['#9fc4de', '#86aecb', '#93b9d4', '#7099b8', '#9fc4de', '#86aecb', '#7099b8'], grass: '#f2f9fd', shadow: '20,50,90', kind: 'icicles', accent: '#d8f4ff' },
      water: { style: 'floes', fill: '#24508f', wave: 'rgba(190,225,255,0.5)', shore: 'rgba(5,20,60,0.5)', extra: '#e6f4ff' },
      obstacle: { style: 'iceblock', c: ['#4d9ad0', '#9fdcf5', 'rgba(255,255,255,0.7)', 'rgba(10,40,90,0.25)'] },
      foldLine: { cut: '#1f3358', edge: 'rgba(255,255,255,0.9)', glow: 'rgba(255,215,100,0.65)' },
      decorChance: 33,
      confetti: ['#ffffff', '#7fd0f0', '#4d9ad0', '#c9e8ff', '#ffd23f', '#ff7aa8'],
      music: { root: 69, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 64, timbre: 'sine', prog: [0, 4, 2, 3], cutoff: 3200 },
      decor: [
        { k: 'fir', w: 3, c: ['#3f7a6a', '#f4fbff', '#6b4a30'] },
        { k: 'drift', w: 2, c: ['#f4fbff', '#c4dcec'] },
        { k: 'crystal', nb: 1, w: 2, c: ['#7fd0f0', '#d8f4ff'] },
        { k: 'tuft', w: 1, c: ['#7aa0c0'] }
      ],
      ui: {
        bg: ['#dcf0fb', '#9fc8e6', '#6f9cc6'], bar: 'rgba(240,248,255,0.8)', barLine: 'rgba(40,80,130,0.22)',
        accent: '#e8f4fc', accentBorder: '#5f8fb8', ink: '#22405e', tip: '#f4faff', tipBorder: '#8db6d8',
        card: ['#f1f8fd', '#bcdcf0']
      }
    },
    { // 3 Волшебный лес
      name: 'Волшебный лес',
      ground: ['#3f6a58', '#386050'], seam: 'rgba(200,180,255,0.07)',
      road: ['#7fd68c', '#f0ffd8'], roadGlow: 'rgba(190,255,170,0.45)',
      paper: '#d8d0f0', paperThick: '#9d90c8', paperEdge: 'rgba(240,235,255,0.9)',
      island: { tones: ['#5b4a96', '#4a3b80', '#54448c', '#3d3070', '#5b4a96', '#4a3b80', '#3d3070'], grass: '#47b88a', shadow: '20,10,50', kind: 'glow', accent: '#5fe0d0' },
      water: { style: 'sparkle', fill: '#5b57d6', wave: 'rgba(210,195,255,0.6)', shore: 'rgba(25,10,80,0.5)', extra: '#f6eaff' },
      obstacle: { style: 'mushroom', c: ['#94528a', '#b57aab', '#e6cfe0', 'rgba(0,0,0,0.28)'] },
      foldLine: { cut: '#f0e8ff', edge: 'rgba(20,10,45,0.85)', glow: 'rgba(255,230,120,0.6)' },
      decorChance: 38,
      confetti: ['#ff9ae0', '#5fe0d0', '#bffcf0', '#ffe680', '#c58bff', '#ffffff'],
      music: { root: 57, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 70, timbre: 'sine', prog: [0, 3, 5, 4], cutoff: 2200 },
      decor: [
        { k: 'glowshroom', w: 3, c: ['#5fe0d0', '#bffcf0', '#e6e0d0'] },
        { k: 'glowflower', w: 2, c: ['#ff9ae0', '#fff0b0', '#3a8a60'] },
        { k: 'menhir', nb: 1, w: 2, c: ['#7a74a8', '#a7a0d4', '#7ff0ff'] },
        { k: 'tuft', w: 1, c: ['#6fd0a0'] }
      ],
      ui: {
        bg: ['#8c7fd0', '#5a4fa8', '#33307a'], bar: 'rgba(235,228,255,0.82)', barLine: 'rgba(70,50,140,0.28)',
        accent: '#eae2ff', accentBorder: '#7a68c0', ink: '#34285e', tip: '#f3eeff', tipBorder: '#9d8ad8',
        card: ['#f1ecff', '#c9b8ef']
      }
    },
    { // 4 Облачный край: закатные розово-персиковые облака, светлая земля
      name: 'Облачный край',
      ground: ['#f8cdb9', '#f3c1ad'], seam: 'rgba(150,60,90,0.10)',
      road: ['#b5607a', '#fffdf6'], roadGlow: null,
      paper: '#fff1e8', paperThick: '#dba9a6', paperEdge: 'rgba(255,255,255,0.95)',
      island: { tones: ['#fbe3ee', '#efc9de', '#f6d6e6', '#e2b4d0', '#fbe3ee', '#efc9de', '#e2b4d0'], grass: '#ffffff', shadow: '130,60,110', kind: 'clouds', accent: '#ffffff' },
      water: { style: 'mist', fill: '#6f86dc', wave: 'rgba(255,255,255,0.6)', shore: 'rgba(40,40,120,0.45)', extra: '#ffffff' },
      obstacle: { style: 'stormcloud', c: ['#58447f', '#7d68a8', 'rgba(255,255,255,0.5)', 'rgba(70,30,80,0.25)'] },
      foldLine: { cut: '#6a2448', edge: 'rgba(255,255,255,0.9)', glow: 'rgba(255,210,90,0.7)' },
      decorChance: 34,
      confetti: ['#ff7a9c', '#ffd36a', '#ffffff', '#c58bff', '#ff9a6a', '#8fd3ff'],
      music: { root: 65, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 72, timbre: 'sine', prog: [0, 4, 3, 5], cutoff: 3000 },
      decor: [
        { k: 'puff', w: 3, c: ['#ffffff', '#f6d9e6'] },
        { k: 'balloon', w: 1, c: ['#e8566f', '#ffd36a', '#8a5a3a'] },
        { k: 'sunspark', w: 2, c: ['#ffcf5a', '#fff4c4'] }
      ],
      ui: {
        bg: ['#ffe2c4', '#f5a9b8', '#9d76c4'], bar: 'rgba(255,240,234,0.8)', barLine: 'rgba(150,60,100,0.24)',
        accent: '#ffe7de', accentBorder: '#c9708c', ink: '#69284a', tip: '#fff2ec', tipBorder: '#e2a0ac',
        card: ['#fff1e6', '#f6b9c6']
      }
    },
    { // 5 Лунная долина: тёмно-серый грунт, бирюзовый свет, звёзды
      name: 'Лунная долина',
      ground: ['#4c515b', '#444953'], seam: 'rgba(160,230,230,0.08)',
      road: ['#2fb8ab', '#e8fffb'], roadGlow: 'rgba(100,235,220,0.38)',
      paper: '#b9c4cf', paperThick: '#6c7684', paperEdge: 'rgba(235,250,255,0.85)',
      island: { tones: ['#6f7885', '#5b6370', '#666e7b', '#4c5360', '#6f7885', '#5b6370', '#4c5360'], grass: '#aab6c4', shadow: '4,8,22', kind: 'moon', accent: '#7ff0ff' },
      water: { style: 'moonlake', fill: '#0e6a86', wave: 'rgba(170,250,245,0.5)', shore: 'rgba(0,25,45,0.55)', extra: '#d4fffa' },
      obstacle: { style: 'moonrock', c: ['#2b2f3a', '#8A93A3', '#2fd6c8', 'rgba(0,0,0,0.35)'] },
      foldLine: { cut: '#e6fffa', edge: 'rgba(8,22,32,0.9)', glow: 'rgba(255,230,120,0.65)' },
      decorChance: 38,
      confetti: ['#7ff0ff', '#fff6c4', '#ffffff', '#2fb8ab', '#9aa2ff', '#ffd23f'],
      music: { root: 55, scale: [0, 2, 3, 7, 10], bpm: 56, timbre: 'sine', prog: [0, 3, 4, 2], cutoff: 1500 },
      decor: [
        { k: 'crater', w: 3, c: ['#383c45', '#5d6370', '#2fb8ab'] },
        { k: 'starspark', w: 3, c: ['#fff6c4', '#9ff5ea'] },
        { k: 'pebbles', w: 2, c: ['#7a818e', '#9aa2b0'] },
        { k: 'crystal', nb: 1, w: 1, c: ['#35d0c0', '#c4fff6'] }
      ],
      ui: {
        bg: ['#3a5272', '#1d2a44', '#0a0f1e'], bar: 'rgba(214,236,240,0.88)', barLine: 'rgba(20,70,80,0.3)',
        accent: '#d3f2ee', accentBorder: '#2c9a95', ink: '#12303a', tip: '#e6f9f6', tipBorder: '#52c2ba',
        card: ['#e2f5f3', '#8dd2cd']
      }
    },
    { // 6 Старый замок: тёплый серо-песчаный камень, закат, башни и знамёна
      name: 'Старый замок',
      ground: ['#d0b992', '#c7af88'], seam: 'rgba(60,45,30,0.09)',
      road: ['#8c7a64', '#f4ead4'], roadGlow: null,
      paper: '#f0e4cc', paperThick: '#a8977a', paperEdge: 'rgba(255,248,230,0.9)',
      island: { tones: ['#a48868', '#8d7358', '#98805f', '#755f48', '#a48868', '#8d7358', '#755f48'], grass: '#8fae55', shadow: '70,40,25', kind: 'sand', accent: '#e0a65e', light: 'rgba(255,150,60,0.5)' },
      water: { style: 'waves', fill: '#3d7a96', wave: 'rgba(255,255,255,0.45)', shore: 'rgba(10,40,60,0.45)', extra: null },
      obstacle: { style: 'wall', c: ['#6b5e50', '#9c8d77', 'rgba(255,240,210,0.35)', 'rgba(0,0,0,0.2)'] },
      foldLine: { cut: '#3a2a1c', edge: 'rgba(255,244,210,0.85)', glow: 'rgba(255,200,100,0.65)' },
      confetti: ['#ff9a3c', '#ffd23f', '#e5484d', '#fff3d0', '#8a6bd0', '#ffffff'],
      decorChance: 32,
      music: { root: 52, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 62, timbre: 'triangle', prog: [0, 5, 3, 4], cutoff: 1700 },
      decor: [
        { k: 'tower', nb: 1, w: 2, c: ['#b7aa92', '#8f8269', '#b5503c'] },
        { k: 'banner', nb: 1, w: 2, c: ['#5a4030', '#c8453a', '#ffd23f'] },
        { k: 'ruin', nb: 1, w: 2, c: ['#ded2b8', '#a89a7e'] },
        { k: 'pebbles', w: 1, c: ['#a09078', '#c4b69c'] },
        { k: 'ivy', w: 2, c: ['#5f9a45', '#4d8a3c'] },
        { k: 'crack', w: 2, c: ['#8a7a64'] },
        { k: 'tuft', w: 2, c: ['#6f9a48'] }
      ],
      ui: {
        bg: ['#f8c8a0', '#d98a6c', '#6e5478'], bar: 'rgba(255,244,228,0.82)', barLine: 'rgba(110,60,40,0.24)',
        accent: '#fff0d6', accentBorder: '#b07a4a', ink: '#4a2c1c', tip: '#fff6e4', tipBorder: '#d9a86a',
        card: ['#fff0d8', '#efc39a']
      }
    },
    { // 7 Город фонарей: вечерний город, бумажные фонарики, крыши
      name: 'Город фонарей',
      ground: ['#8089ba', '#7a83b4'], seam: 'rgba(255,255,255,0.08)',
      road: ['#c99a48', '#fff3d2'], roadGlow: 'rgba(255,214,120,0.3)',
      paper: '#efe6f2', paperThick: '#8c80ac', paperEdge: 'rgba(255,250,255,0.9)',
      island: { tones: ['#6c6194', '#5a5080', '#645a8a', '#4c4374', '#6c6194', '#5a5080', '#4c4374'], grass: '#aaa0d2', shadow: '25,15,55', kind: 'glow', accent: '#ffb347' },
      water: { style: 'sparkle', fill: '#2f5f9c', wave: 'rgba(255,220,150,0.5)', shore: 'rgba(10,15,50,0.5)', extra: '#ffd98a' },
      obstacle: { style: 'lamphouse', c: ['#eadbc6', '#c0584f', '#ffc866', 'rgba(0,0,0,0.3)'] },
      foldLine: { cut: '#2a1f4d', edge: 'rgba(255,244,210,0.9)', glow: 'rgba(255,214,120,0.7)' },
      confetti: ['#ff7a45', '#ffd23f', '#ff5d8f', '#8f9bff', '#fff3d0', '#4fd6c4'],
      decorChance: 34,
      music: { root: 67, scale: [0, 2, 5, 7, 9], bpm: 96, timbre: 'triangle', prog: [0, 3, 1, 4], cutoff: 3400 },
      decor: [
        { k: 'lantern', w: 3, c: ['#ff7a3c', '#ffd98a', '#5a3a2a'] },
        { k: 'roof', nb: 1, w: 2, c: ['#d9cfe6', '#b0605a', '#ffe08a'] },
        { k: 'sunspark', w: 1, c: ['#ffcf5a', '#fff4c4'] },
        { k: 'pebbles', w: 1, c: ['#7a74a0', '#9a94c4'] }
      ],
      ui: {
        bg: ['#4a4fa6', '#2a2b63', '#1c1d45'], bar: 'rgba(250,240,255,0.9)', barLine: 'rgba(60,40,110,0.28)',
        accent: '#fbe9ff', accentBorder: '#8a68c0', ink: '#2e1f5a', tip: '#f6eeff', tipBorder: '#a98ad8',
        card: ['#f4e8ff', '#b8a4e6']
      }
    },
    { // 8 Подводный риф: бирюзовое дно, кораллы, пузыри
      name: 'Подводный риф', reachB: 'rgba(18,150,140,0.97)',
      ground: ['#35b8b2', '#2eaea9'], seam: 'rgba(255,255,255,0.10)',
      road: ['#d4b872', '#fff2c6'], roadGlow: null,
      paper: '#e8fbf7', paperThick: '#5fb7c2', paperEdge: 'rgba(255,255,255,0.92)',
      island: { tones: ['#4c7ea8', '#3b6891', '#456f9c', '#2f547c', '#4c7ea8', '#3b6891', '#2f547c'], grass: '#f1dfa4', shadow: '5,40,70', kind: 'coral', accent: '#ff8fa3' },
      water: { style: 'reef', fill: '#1d5aa6', wave: 'rgba(170,230,255,0.45)', shore: 'rgba(5,25,70,0.5)', extra: 'rgba(200,240,255,0.85)' },
      obstacle: { style: 'coral', c: ['#e8486f', '#ff9db2', '#ffe1e8', 'rgba(0,0,0,0.25)'] },
      foldLine: { cut: '#0b3a5a', edge: 'rgba(235,255,250,0.9)', glow: 'rgba(160,255,240,0.65)' },
      confetti: ['#ff8fa3', '#ffd23f', '#4fd6c4', '#8fd3ff', '#ffffff', '#ff9a3c'],
      decorChance: 34,
      music: { root: 64, scale: [0, 2, 4, 7, 9], bpm: 84, timbre: 'sine', prog: [0, 5, 3, 4], cutoff: 2300 },
      decor: [
        { k: 'coral', nb: 1, w: 2, c: ['#ff7a8f', '#ffc2cc'] },
        { k: 'bubbles', w: 2, c: ['rgba(235,250,255,0.9)'] },
        { k: 'pebbles', w: 1, c: ['#7fb2b8', '#a8d2d4'] },
        { k: 'glowflower', w: 1, c: ['#ffd1e8', '#fff3a0'] }
      ],
      ui: {
        bg: ['#8fe6e4', '#2fa9bf', '#0f5a8e'], bar: 'rgba(240,255,252,0.82)', barLine: 'rgba(10,80,110,0.25)',
        accent: '#e9fffb', accentBorder: '#2c9aa6', ink: '#0d3a52', tip: '#effffc', tipBorder: '#5cc3c8',
        card: ['#e3fffa', '#8edfdc']
      }
    },
    { // 9 Вулкан: тёмный базальт, лава, светлая пепельная дорога
      name: 'Вулкан',
      ground: ['#645e6c', '#5d5765'], seam: 'rgba(255,150,80,0.10)',
      road: ['#c9b79c', '#fff0d6'], roadGlow: 'rgba(255,140,60,0.28)',
      paper: '#efe3d6', paperThick: '#7b6558', paperEdge: 'rgba(255,240,225,0.9)',
      island: { tones: ['#5a3a3a', '#46292f', '#533339', '#3a2025', '#5a3a3a', '#46292f', '#3a2025'], grass: '#2e2a33', shadow: '30,5,5', kind: 'lava', accent: '#ff7a2a' },
      water: { style: 'lava', fill: '#d9361a', wave: 'rgba(255,196,70,0.7)', shore: 'rgba(40,5,0,0.55)', extra: '#ffd23f' },
      obstacle: { style: 'basalt', c: ['#3a3542', '#a89fba', '#ffb347', 'rgba(0,0,0,0.35)'] },
      bridge: { plank: '#5c5462', line: '#2e2a34', edge: '#1b171f' },
      foldLine: { cut: '#1a0d12', edge: 'rgba(255,236,210,0.9)', glow: 'rgba(255,150,70,0.7)' },
      confetti: ['#ff7a2a', '#ffd23f', '#ff4a3c', '#fff0d0', '#ff9a3c', '#c8c0d0'],
      decorChance: 36,
      music: { root: 52, scale: [0, 3, 5, 7, 10], bpm: 108, timbre: 'square', prog: [0, 0, 3, 4], cutoff: 1500 },
      decor: [
        { k: 'spire', nb: 1, w: 2, c: ['#2c2832', '#7b7188'] },
        { k: 'ember', w: 2, c: ['#ff7a2a', '#ffd23f'] },
        { k: 'pebbles', w: 1, c: ['#6a6272', '#8a8296'] },
        { k: 'crack', w: 1, c: ['#2a252e'] }
      ],
      ui: {
        bg: ['#ffa066', '#9a3434', '#2a0f1c'], bar: 'rgba(255,240,226,0.9)', barLine: 'rgba(110,40,30,0.3)',
        accent: '#fff0e0', accentBorder: '#b8502c', ink: '#40140e', tip: '#fff3e6', tipBorder: '#d9774a',
        card: ['#ffe9d6', '#e89a78']
      }
    },
    { // 10 Сад сакуры: розовый и зелёный, лепестки, каменные фонари
      name: 'Сад сакуры',
      ground: ['#efcfd9', '#e8c6d2'], seam: 'rgba(150,60,90,0.09)',
      road: ['#d39aa6', '#fffaf6'], roadGlow: null,
      paper: '#fff3f6', paperThick: '#d9a0b4', paperEdge: 'rgba(255,255,255,0.92)',
      island: { tones: ['#9a6a5c', '#835549', '#8e6054', '#6e4439', '#9a6a5c', '#835549', '#6e4439'], grass: '#f7a9c6', shadow: '60,25,40', kind: 'petals', accent: '#ff9fc0' },
      water: { style: 'pond', fill: '#5fa9d8', wave: 'rgba(255,255,255,0.5)', shore: 'rgba(20,60,100,0.4)', extra: '#ffc2d8' },
      obstacle: { style: 'toro', c: ['#8f949c', '#bcc1c8', '#ffd98a', 'rgba(0,0,0,0.25)'] },
      foldLine: { cut: '#5a2a3c', edge: 'rgba(255,244,246,0.9)', glow: 'rgba(255,190,215,0.7)' },
      confetti: ['#ff9fc0', '#ffd3e2', '#ffffff', '#9ee08f', '#ffd23f', '#c4a0ff'],
      decorChance: 35,
      music: { root: 69, scale: [0, 2, 3, 7, 8], bpm: 70, timbre: 'triangle', prog: [0, 4, 3, 0], cutoff: 2800 },
      decor: [
        { k: 'sakura', nb: 1, w: 2, c: ['#7a4b3a', '#ff9fc0', '#ffc6da'] },
        { k: 'petals', w: 2, c: ['#ff9fc0', '#ffd3e2', '#ffffff'] },
        { k: 'tuft', w: 1, c: ['#5ea64c'] },
        { k: 'pebbles', w: 1, c: ['#9aa0a8', '#c0c5cc'] }
      ],
      ui: {
        bg: ['#ffe0ea', '#f6a9c8', '#8e6fb4'], bar: 'rgba(255,246,248,0.85)', barLine: 'rgba(140,60,90,0.22)',
        accent: '#fff1f5', accentBorder: '#d77aa0', ink: '#5a2440', tip: '#fff6f8', tipBorder: '#e8a0bd',
        card: ['#fff0f4', '#f5b5cd']
      }
    },
    { // 11 Карамельная страна: пастель, леденцы, вафельная земля, шоколад
      name: 'Карамельная страна', reachB: 'rgba(18,150,140,0.97)',
      ground: ['#b3e8d2', '#a9e1ca'], seam: 'rgba(40,130,100,0.14)',
      road: ['#ff8fbd', '#fffafd'], roadGlow: null,
      paper: '#fff4f8', paperThick: '#e79ac0', paperEdge: 'rgba(255,255,255,0.95)',
      island: { tones: ['#d49a5a', '#bd8247', '#c98d50', '#a66d3a', '#d49a5a', '#bd8247', '#a66d3a'], grass: '#fff6fb', shadow: '90,40,20', kind: 'candy', accent: '#ff6fa8' },
      water: { style: 'syrup', fill: '#9060e0', wave: 'rgba(255,255,255,0.65)', shore: 'rgba(40,15,100,0.45)', extra: '#ffffff' },
      obstacle: { style: 'candy', c: ['#ff5d8f', '#ffffff', '#6fd3ff', 'rgba(0,0,0,0.25)'] },
      bridge: { plank: '#f6dca4', line: '#d8a45c', edge: '#ffffff' },
      foldLine: { cut: '#6a2a4a', edge: 'rgba(255,248,252,0.95)', glow: 'rgba(255,170,215,0.7)' },
      confetti: ['#ff5d8f', '#ffd23f', '#4fc3f7', '#7bd88f', '#c4a0ff', '#ffffff'],
      decorChance: 34,
      music: { root: 72, scale: [0, 2, 4, 7, 9], bpm: 120, timbre: 'square', prog: [0, 4, 5, 3], cutoff: 3600 },
      decor: [
        { k: 'lollipop', nb: 1, w: 2, c: ['#ff5d8f', '#ffffff'] },
        { k: 'gumdrop', nb: 1, w: 1, c: ['#7bd88f'] },
        { k: 'sprinkles', w: 2, c: ['#ff5d8f', '#4fc3f7', '#ffd23f', '#ffffff'] },
        { k: 'pebbles', w: 1, c: ['#8fd0b4', '#d6f5e8'] }
      ],
      ui: {
        bg: ['#ffeaf4', '#ffb5d8', '#a994f0'], bar: 'rgba(255,248,252,0.88)', barLine: 'rgba(150,60,110,0.24)',
        accent: '#fff3f9', accentBorder: '#e06aa0', ink: '#5a1f44', tip: '#fff8fc', tipBorder: '#f0a0c8',
        card: ['#fff0f7', '#ffbcdc']
      }

    }
  ];
  Themes.REQUIRED = ['confetti', 'name', 'ground', 'seam', 'road', 'paper', 'paperThick', 'paperEdge', 'island', 'water', 'obstacle', 'decor', 'decorChance', 'foldLine', 'music', 'ui'];
  Themes.get = function (world) { return Themes[world] || Themes[0]; };
  FW.Themes = Themes;
})(window.FW = window.FW || {});
