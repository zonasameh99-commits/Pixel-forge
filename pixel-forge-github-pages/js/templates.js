/* PIXEL FORGE — templates.js : original, fully editable starter designs built from ordinary elements */
(function () {
  'use strict';
  const PF = window.PF;

  const solid = (c) => ({ type: 'solid', color: c });
  const grad = (a, b, angle) => ({ type: 'linear', color: a, color2: b, angle: angle == null ? 135 : angle });
  const fillOf = (f) => (typeof f === 'string' ? solid(f) : f);
  const R = (x, y, w, h, f, o) => PF.makeEl('rect', Object.assign({ x, y, w, h, fill: fillOf(f) }, o));
  const E = (x, y, w, h, f, o) => PF.makeEl('ellipse', Object.assign({ x, y, w, h, fill: fillOf(f) }, o));
  const T = (text, x, y, w, size, color, o) => PF.makeEl('text', Object.assign({ text, x, y, w, size, fill: solid(color) }, o));
  const L = (x, y, len, color, width, rot, o) => PF.makeEl('line', Object.assign({ x, y, w: len, rotation: rot || 0, stroke: { on: true, color, width, dash: 'solid' } }, o));
  const S = (type, x, y, w, h, f, o) => PF.makeEl(type, Object.assign({ x, y, w, h, fill: fillOf(f) }, o));
  const AG = 'Archivo Black', BN = 'Bebas Neue', AN = 'Anton', PD = 'Playfair Display', DM = 'DM Serif Display', SG = 'Space Grotesk', HG = 'Hanken Grotesk', PA = 'Pacifico', OS = 'Oswald';

  const list = [
    {
      id: 'summer-sale', name: 'Summer Sale', cat: 'Social post', w: 1080, h: 1080, bg: solid('#16171a'),
      build: () => [
        E(520, -140, 760, 760, grad('#c6ff3d', '#7cf5b0', 135)),
        E(640, 700, 360, 360, solid('#ff5d73')),
        T('SUMMER\nSALE', 80, 150, 920, 160, '#ffffff', { family: AG, weight: 400, lineHeight: 0.98, name: 'Headline' }),
        T('Up to 50% off the whole shop', 84, 560, 800, 48, '#f2f3f5', { family: HG, weight: 600 }),
        R(84, 740, 340, 96, '#c6ff3d', { radius: 48, name: 'Button' }),
        T('Shop now', 84, 767, 340, 40, '#16171a', { family: HG, weight: 800, align: 'center' }),
        T('forgeandfield.shop  ·  ends Sunday', 84, 940, 700, 30, '#8b8d96', { family: HG, weight: 500 }),
      ],
    },
    {
      id: 'quote-card', name: 'Quote Card', cat: 'Social post', w: 1080, h: 1080, bg: solid('#f3eee3'),
      build: () => [
        R(0, 0, 36, 1080, '#c6ff3d', { name: 'Accent bar' }),
        T('“', 110, 40, 300, 420, '#16171a', { family: PD, weight: 900, lineHeight: 1 }),
        T('Design is intelligence made visible.', 110, 380, 860, 100, '#16171a', { family: PD, weight: 700, lineHeight: 1.1, name: 'Quote' }),
        L(114, 820, 140, '#16171a', 6, 0),
        T('Alina Wheeler', 110, 850, 600, 44, '#16171a', { family: HG, weight: 800 }),
        T('Designing Brand Identity', 110, 906, 600, 32, '#6b6a66', { family: HG, weight: 500 }),
      ],
    },
    {
      id: 'new-arrival', name: 'New Arrival', cat: 'Social post', w: 1080, h: 1080, bg: grad('#ff5d73', '#ffb36b', 150),
      build: () => [
        E(190, 230, 700, 700, '#ffffff', { opacity: 0.2 }),
        E(260, 300, 560, 560, '#ffffff', { shadow: { on: true, color: '#7a1f2c', alpha: 0.35, blur: 60, x: 0, y: 30 } }),
        S('star', 380, 420, 320, 320, grad('#ff5d73', '#ffb36b', 90), { points: 8, inner: 0.62, rotation: 8 }),
        T('NEW', 70, 60, 500, 150, '#ffffff', { family: BN, weight: 400, spacing: 4 }),
        T('Just landed: the Autumn collection', 70, 190, 520, 40, '#ffffff', { family: HG, weight: 600 }),
        T('Free shipping over $50', 70, 960, 600, 40, '#ffffff', { family: HG, weight: 700 }),
        S('arrow', 830, 950, 180, 70, '#ffffff'),
      ],
    },
    {
      id: 'weekend-workshop', name: 'Weekend Workshop', cat: 'Instagram story', w: 1080, h: 1920, bg: grad('#4cc9f0', '#7b2ff7', 160),
      build: () => [
        E(-220, 1180, 900, 900, '#ffffff', { opacity: 0.12 }),
        E(620, -160, 640, 640, '#ffffff', { opacity: 0.1 }),
        T('WEEKEND\nWORKSHOP', 80, 330, 920, 215, '#ffffff', { family: BN, weight: 400, lineHeight: 0.92, spacing: 2 }),
        T('Learn to build your first interactive poster in one afternoon.', 84, 900, 760, 52, '#ffffff', { family: HG, weight: 500, lineHeight: 1.25 }),
        R(84, 1120, 520, 110, '#16171a', { radius: 55, name: 'Date pill' }),
        T('Sat 14 · 10:00', 84, 1150, 520, 48, '#c6ff3d', { family: HG, weight: 800, align: 'center' }),
        T('Swipe up to reserve a seat', 84, 1700, 912, 44, '#ffffff', { family: HG, weight: 700, align: 'center' }),
        S('arrow', 470, 1780, 140, 70, '#ffffff', { rotation: -90 }),
      ],
    },
    {
      id: 'daily-question', name: 'Daily Question', cat: 'Instagram story', w: 1080, h: 1920, bg: solid('#c6ff3d'),
      build: () => [
        R(90, 480, 900, 760, '#ffffff', { radius: 64, shadow: { on: true, color: '#16171a', alpha: 0.25, blur: 0, x: 18, y: 18 }, stroke: { on: true, color: '#16171a', width: 6, dash: 'solid' }, name: 'Card' }),
        T('Question of the day', 150, 560, 780, 40, '#6b6a66', { family: HG, weight: 700 }),
        T('What are you building this week?', 150, 650, 780, 100, '#16171a', { family: SG, weight: 700, lineHeight: 1.1 }),
        R(150, 1080, 780, 96, '#f1f2f4', { radius: 28, name: 'Answer box' }),
        T('Type your answer…', 190, 1107, 700, 38, '#8b8d96', { family: HG, weight: 500 }),
        S('heart', 840, 360, 130, 118, '#ff5d73', { rotation: 14 }),
        T('Reply to this story', 90, 1500, 900, 48, '#16171a', { family: HG, weight: 800, align: 'center' }),
      ],
    },
    {
      id: 'built-in-24', name: 'Built It in 24 Hours', cat: 'YouTube thumbnail', w: 1280, h: 720, bg: solid('#ffd23f'),
      build: () => [
        R(0, 0, 1280, 720, grad('#ffd23f', '#ff9f1c', 160)),
        E(760, 70, 520, 520, '#16171a'),
        S('star', 800, 90, 440, 440, '#ff3b4a', { points: 12, inner: 0.78 }),
        T('24H', 835, 190, 370, 230, '#ffffff', { family: AN, weight: 400, align: 'center' }),
        T('I BUILT\nAN APP\nIN', 60, 40, 700, 170, '#16171a', { family: AN, weight: 400, lineHeight: 0.98, name: 'Title' }),
        R(60, 600, 520, 84, '#16171a', { radius: 14 }),
        T('NO CODING EXPERIENCE', 60, 620, 520, 40, '#ffd23f', { family: OS, weight: 700, align: 'center', spacing: 2 }),
        S('arrow', 600, 610, 120, 70, '#ff3b4a'),
      ],
    },
    {
      id: 'tier-list', name: 'Tier List', cat: 'YouTube thumbnail', w: 1280, h: 720, bg: solid('#121316'),
      build: () => {
        const tiers = [['S', '#ff5d73'], ['A', '#ffb36b'], ['B', '#ffd23f'], ['C', '#c6ff3d']];
        const out = [];
        tiers.forEach((t, i) => {
          const y = 70 + i * 140;
          out.push(R(60, y, 150, 124, t[1], { radius: 16 }), T(t[0], 60, y + 12, 150, 100, '#16171a', { family: AG, weight: 400, align: 'center' }), R(222, y, 520, 124, '#1d1e22', { radius: 16 }));
          for (let j = 0; j < 3 - (i > 2 ? 1 : 0); j++) out.push(E(240 + j * 150, y + 14, 96, 96, t[1], { opacity: 0.85 - j * 0.2 }));
        });
        out.push(T('RANKING EVERY\nDESIGN TOOL', 790, 120, 470, 92, '#ffffff', { family: AN, weight: 400, lineHeight: 1 }), R(790, 400, 400, 8, '#c6ff3d'), T('The results will surprise you', 790, 430, 440, 40, '#c6ff3d', { family: HG, weight: 700 }));
        return out;
      },
    },
    {
      id: 'midnight-jazz', name: 'Midnight Jazz Night', cat: 'Poster', w: 1200, h: 1800, bg: grad('#0b1026', '#3a1c71', 170),
      build: () => [
        E(250, 160, 700, 700, grad('#fff4c2', '#ffb36b', 160), { shadow: { on: true, color: '#ffb36b', alpha: 0.55, blur: 120, x: 0, y: 0 }, name: 'Moon' }),
        E(120, 560, 960, 420, '#0b1026', { opacity: 0.55 }),
        R(0, 1010, 1200, 790, '#0b1026'),
        T('MIDNIGHT\nJAZZ NIGHT', 90, 1040, 1020, 124, '#fff4c2', { family: DM, weight: 400, lineHeight: 1, align: 'center' }),
        L(500, 1390, 200, '#ffb36b', 5, 0),
        T('Live quartet · Friday 22 March · 9 pm', 90, 1430, 1020, 44, '#ffffff', { family: HG, weight: 600, align: 'center' }),
        T('The Blue Door, 18 Canal Street\nTickets from $15 at the door', 90, 1560, 1020, 36, '#b9b4d6', { family: HG, weight: 500, align: 'center', lineHeight: 1.4 }),
      ],
    },
    {
      id: 'architecture-expo', name: 'Architecture Expo', cat: 'Poster', w: 1200, h: 1800, bg: solid('#e8e5de'),
      build: () => [
        R(80, 80, 1040, 1000, '#16171a'),
        R(80, 80, 520, 1000, '#c6ff3d'),
        E(600, 330, 520, 520, '#e8e5de'),
        R(220, 220, 220, 640, '#16171a'),
        T('Form\n& Space', 80, 1130, 1040, 200, '#16171a', { family: SG, weight: 700, lineHeight: 0.95, spacing: -4 }),
        L(84, 1540, 1032, '#16171a', 4, 0),
        T('International Architecture Expo\n12 – 28 September · Hall 4', 80, 1580, 700, 38, '#16171a', { family: HG, weight: 600, lineHeight: 1.35 }),
        T('2025', 820, 1570, 300, 90, '#16171a', { family: SG, weight: 700, align: 'right' }),
      ],
    },
    {
      id: 'bakery-opening', name: 'Grand Opening', cat: 'Flyer', w: 1240, h: 1748, bg: solid('#fff1dc'),
      build: () => [
        E(-200, -240, 900, 900, '#ffb36b', { opacity: 0.55 }),
        E(780, 1180, 700, 700, '#ff8a5b', { opacity: 0.35 }),
        T('Grand\nOpening', 90, 180, 1060, 220, '#3b1d0a', { family: DM, weight: 400, lineHeight: 0.95 }),
        T('Saturday, 5 April · 8 am to 6 pm', 94, 640, 1000, 50, '#a3441b', { family: HG, weight: 800 }),
        R(94, 760, 1052, 8, '#3b1d0a'),
        T('Free coffee with every pastry\nLive acoustic music at noon\nBake-along for kids at 2 pm\nOpening-day loaf — just $2', 94, 830, 1000, 52, '#3b1d0a', { family: HG, weight: 600, lineHeight: 1.7 }),
        R(94, 1330, 560, 120, '#3b1d0a', { radius: 60 }),
        T('Come say hello', 94, 1365, 560, 52, '#fff1dc', { family: HG, weight: 800, align: 'center' }),
        T('Rye & Rise Bakery · 42 Mill Lane', 94, 1560, 1000, 38, '#3b1d0a', { family: HG, weight: 600 }),
      ],
    },
    {
      id: 'soft-waves', name: 'Soft Waves', cat: 'Wallpaper', w: 1920, h: 1080, bg: grad('#1b2735', '#0f3a4a', 120),
      build: () => [
        E(-300, 520, 1500, 1500, '#4cc9f0', { opacity: 0.14 }),
        E(500, 640, 1700, 1700, '#7cf5b0', { opacity: 0.12 }),
        E(1100, 140, 560, 560, grad('#c6ff3d', '#4cc9f0', 135), { opacity: 0.9, name: 'Sun' }),
        T('Stay curious', 120, 380, 1100, 190, '#ffffff', { family: PA, weight: 400 }),
        T('Make something small today.', 128, 600, 900, 48, '#cfe9f1', { family: HG, weight: 500 }),
      ],
    },
    {
      id: 'neon-grid', name: 'Neon Grid', cat: 'Wallpaper', w: 1170, h: 2532, bg: grad('#120b2e', '#2a0f4a', 180),
      build: () => {
        const out = [E(185, 760, 800, 800, grad('#ffd23f', '#ff3b8d', 180), { name: 'Sun', shadow: { on: true, color: '#ff3b8d', alpha: 0.6, blur: 140, x: 0, y: 0 } }), R(0, 1260, 1170, 1272, '#120b2e')];
        for (let i = 0; i < 9; i++) out.push(L(0, 1290 + i * i * 15 + i * 25, 1170, '#c6ff3d', 3, 0, { opacity: 0.35 + i * 0.07 }));
        for (let i = -5; i <= 5; i++) out.push(L(585 + i * 60 - 650 * Math.sin(Math.atan(i * 0.12)) , 1900, 1300, '#c6ff3d', 3, 90 + i * 6.2, { opacity: 0.45, x: 585 + i * 240 - 650, y: 1900 }));
        out.push(T('FOCUS', 100, 240, 970, 230, '#ffffff', { family: BN, weight: 400, align: 'center', spacing: 14 }), T('one thing at a time', 100, 480, 970, 52, '#ff9ccb', { family: HG, weight: 600, align: 'center', spacing: 4 }));
        return out;
      },
    },
  ];

  PF.templates = {
    list,
    categories: ['All', 'Social post', 'Instagram story', 'YouTube thumbnail', 'Poster', 'Flyer', 'Wallpaper'],
    /** a fresh document object for a template (new element ids every time) */
    makeDoc(t, extra) {
      return PF.newDoc(Object.assign({ name: t.name, width: t.w, height: t.h, bg: Object.assign({ type: 'solid', color: '#ffffff', color2: '#c6ff3d', angle: 135, assetId: null, fit: 'cover' }, t.bg), elements: t.build() }, extra || {}));
    },
  };
})();
