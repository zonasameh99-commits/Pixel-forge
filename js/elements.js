/* PIXEL FORGE — elements.js : element model, shape paths, text layout, font handling */
(function () {
  'use strict';
  const PF = window.PF;

  /* ---------- fonts ---------- */
  PF.FONTS = [
    { n: 'Hanken Grotesk', fb: 'system-ui, sans-serif', web: 1 },
    { n: 'Inter', fb: 'system-ui, sans-serif', web: 1 },
    { n: 'Space Grotesk', fb: 'system-ui, sans-serif', web: 1 },
    { n: 'Montserrat', fb: 'Arial, sans-serif', web: 1 },
    { n: 'Poppins', fb: 'Arial, sans-serif', web: 1 },
    { n: 'Bebas Neue', fb: 'Impact, sans-serif', web: 1 },
    { n: 'Anton', fb: 'Impact, sans-serif', web: 1 },
    { n: 'Archivo Black', fb: 'Arial Black, sans-serif', web: 1 },
    { n: 'Oswald', fb: 'Arial Narrow, sans-serif', web: 1 },
    { n: 'Playfair Display', fb: 'Georgia, serif', web: 1 },
    { n: 'DM Serif Display', fb: 'Georgia, serif', web: 1 },
    { n: 'Fraunces', fb: 'Georgia, serif', web: 1 },
    { n: 'Lora', fb: 'Georgia, serif', web: 1 },
    { n: 'Caveat', fb: 'cursive', web: 1 },
    { n: 'Pacifico', fb: 'cursive', web: 1 },
    { n: 'Arial', fb: 'Helvetica, sans-serif' },
    { n: 'Verdana', fb: 'sans-serif' },
    { n: 'Trebuchet MS', fb: 'sans-serif' },
    { n: 'Georgia', fb: 'serif' },
    { n: 'Times New Roman', fb: 'serif' },
    { n: 'Courier New', fb: 'monospace' },
    { n: 'Impact', fb: 'sans-serif' },
  ];
  const fontMap = {};
  PF.FONTS.forEach((f) => { fontMap[f.n] = f; });
  PF.fontVersion = 0;
  const loading = new Set();
  PF.fonts = {
    stack(family) { const f = fontMap[family]; return '"' + family + '", ' + (f ? f.fb : 'sans-serif'); },
    /** make sure a web font weight is loaded; re-layout & redraw when it arrives */
    ensure(family, weight, italic) {
      const f = fontMap[family];
      if (!f || !f.web || !document.fonts || !document.fonts.load) return;
      const key = family + weight + (italic ? 'i' : '');
      if (loading.has(key)) return;
      loading.add(key);
      document.fonts.load((italic ? 'italic ' : '') + weight + ' 32px "' + family + '"').then(function () {
        PF.fontVersion++;
        PF.fitAllText();
        PF.bus.emit('render');
        PF.bus.emit('fonts');
      }).catch(function () { /* offline: fallback font stays */ });
    },
  };

  /* ---------- tree helpers ---------- */
  PF.walk = function (list, fn) { list.forEach((e) => { fn(e); if (e.children) PF.walk(e.children, fn); }); };

  /* ---------- element factory ---------- */
  const NAMES = { rect: 'Rectangle', ellipse: 'Ellipse', line: 'Line', polygon: 'Polygon', star: 'Star', arrow: 'Arrow', heart: 'Heart', text: 'Text', image: 'Image', group: 'Group' };
  PF.TYPE_NAMES = NAMES;
  PF.SHAPES = ['rect', 'ellipse', 'polygon', 'star', 'arrow', 'heart'];

  PF.makeEl = function (type, p) {
    p = p || {};
    const el = {
      id: PF.uid('e'), type, name: p.name || NAMES[type] || 'Layer',
      x: 0, y: 0, w: 200, h: 200, rotation: 0, flipX: false, flipY: false,
      opacity: 1, visible: true, locked: false, lockAspect: false,
      fill: { type: 'solid', color: '#c6ff3d', color2: '#16171a', angle: 135 },
      stroke: { on: false, color: '#16171a', width: 6, dash: 'solid' },
      shadow: { on: false, color: '#000000', alpha: 0.35, blur: 24, x: 0, y: 10 },
    };
    if (type === 'rect') el.radius = 0;
    if (type === 'polygon') el.sides = 6;
    if (type === 'star') { el.points = 5; el.inner = 0.45; }
    if (type === 'line') { el.h = 0; el.w = 300; el.fill.type = 'none'; el.stroke = { on: true, color: '#16171a', width: 8, dash: 'solid' }; }
    if (type === 'text') {
      Object.assign(el, { text: 'Add your text', family: 'Hanken Grotesk', size: 72, weight: 700, italic: false, underline: false, upper: false, align: 'left', lineHeight: 1.15, spacing: 0, w: 480, h: 80, nameAuto: true });
      el.fill = { type: 'solid', color: '#16171a', color2: '#c6ff3d', angle: 90 };
    }
    if (type === 'image') { Object.assign(el, { assetId: null, crop: { x: 0, y: 0, w: 1, h: 1 }, radius: 0, lockAspect: true }); el.fill.type = 'none'; }
    if (type === 'group') { el.children = []; el.fill.type = 'none'; }
    for (const k in p) {
      if (k === 'fill' || k === 'stroke' || k === 'shadow' || k === 'crop') Object.assign(el[k], p[k]);
      else el[k] = p[k];
    }
    if (type === 'text') PF.fitText(el);
    return el;
  };
  /** deep copy with fresh ids */
  PF.cloneEl = function (el) {
    const c = PF.clone(el);
    (function reid(e) { e.id = PF.uid('e'); delete e._tl; if (e.children) e.children.forEach(reid); })(c);
    return c;
  };
  PF.elName = function (el) {
    if (el.type === 'text' && el.nameAuto !== false) { const t = (el.text || '').replace(/\s+/g, ' ').trim(); return t ? t.slice(0, 28) : 'Text'; }
    return el.name || NAMES[el.type];
  };

  /* ---------- shape paths (single source for canvas Path2D and SVG export) ---------- */
  const f = (n) => Math.round(n * 1000) / 1000;
  function polyPts(w, h, n, rot0, inner) {
    const pts = [], cx = w / 2, cy = h / 2;
    const total = inner ? n * 2 : n;
    for (let i = 0; i < total; i++) {
      const a = rot0 + (i * 2 * Math.PI) / total;
      const r = inner && i % 2 ? inner : 1;
      pts.push([cx + Math.cos(a) * cx * r, cy + Math.sin(a) * cy * r]);
    }
    return pts;
  }
  const poly = (pts) => 'M' + pts.map((p) => f(p[0]) + ',' + f(p[1])).join('L') + 'Z';

  PF.shapePath = function (el) {
    const w = Math.max(el.w, 0), h = Math.max(el.h, 0);
    switch (el.type) {
      case 'rect':
      case 'image': {
        const r = Math.min(el.radius || 0, w / 2, h / 2);
        if (r <= 0) return 'M0,0H' + f(w) + 'V' + f(h) + 'H0Z';
        return 'M' + f(r) + ',0H' + f(w - r) + 'A' + f(r) + ',' + f(r) + ' 0 0 1 ' + f(w) + ',' + f(r) + 'V' + f(h - r) + 'A' + f(r) + ',' + f(r) + ' 0 0 1 ' + f(w - r) + ',' + f(h) + 'H' + f(r) + 'A' + f(r) + ',' + f(r) + ' 0 0 1 0,' + f(h - r) + 'V' + f(r) + 'A' + f(r) + ',' + f(r) + ' 0 0 1 ' + f(r) + ',0Z';
      }
      case 'ellipse':
        return 'M0,' + f(h / 2) + 'A' + f(w / 2) + ',' + f(h / 2) + ' 0 1 0 ' + f(w) + ',' + f(h / 2) + 'A' + f(w / 2) + ',' + f(h / 2) + ' 0 1 0 0,' + f(h / 2) + 'Z';
      case 'polygon': return poly(polyPts(w, h, Math.max(3, el.sides | 0), -Math.PI / 2));
      case 'star': return poly(polyPts(w, h, Math.max(3, el.points | 0), -Math.PI / 2, PF.clamp(el.inner, 0.1, 0.95)));
      case 'arrow': return poly([[0, h * 0.3], [w * 0.58, h * 0.3], [w * 0.58, 0], [w, h / 2], [w * 0.58, h], [w * 0.58, h * 0.7], [0, h * 0.7]]);
      case 'heart': {
        const P = (a) => a.map((v, i) => f(v * (i % 2 ? h : w))).join(',');
        return 'M' + P([0.5, 1]) + 'C' + P([0.15, 0.72, 0, 0.5, 0, 0.3]) + 'C' + P([0, 0.13, 0.13, 0, 0.28, 0]) + 'C' + P([0.38, 0, 0.46, 0.05, 0.5, 0.14]) + 'C' + P([0.54, 0.05, 0.62, 0, 0.72, 0]) + 'C' + P([0.87, 0, 1, 0.13, 1, 0.3]) + 'C' + P([1, 0.5, 0.85, 0.72, 0.5, 1]) + 'Z';
      }
      case 'line': return 'M0,' + f(h / 2) + 'H' + f(w);
    }
    return 'M0,0H' + f(w) + 'V' + f(h) + 'H0Z';
  };
  const pcache = new Map();
  PF.path2d = function (d) {
    let p = pcache.get(d);
    if (!p) { p = new Path2D(d); if (pcache.size > 600) pcache.clear(); pcache.set(d, p); }
    return p;
  };

  /* ---------- text layout ---------- */
  const mctx = document.createElement('canvas').getContext('2d');
  PF.fontString = (el, size) => (el.italic ? 'italic ' : '') + el.weight + ' ' + (size || el.size) + 'px ' + PF.fonts.stack(el.family);
  PF.textMeasure = function (el, str) {
    mctx.font = PF.fontString(el);
    return mctx.measureText(str).width + (el.spacing || 0) * str.length;
  };
  /** Word-wrap the text to el.w. Returns {lines:[{t,w}], lh, h}; cached on the element. */
  PF.layoutText = function (el) {
    const sig = [el.text, el.family, el.size, el.weight, el.italic, el.spacing, el.upper, Math.round(el.w), el.lineHeight, PF.fontVersion].join('|');
    if (el._tl && el._tl.sig === sig) return el._tl;
    PF.fonts.ensure(el.family, el.weight, el.italic);
    mctx.font = PF.fontString(el);
    const raw = el.upper ? String(el.text || '').toUpperCase() : String(el.text || '');
    const meas = (s) => mctx.measureText(s).width + (el.spacing || 0) * s.length;
    const lines = [];
    raw.split('\n').forEach((para) => {
      if (para === '') { lines.push({ t: '', w: 0 }); return; }
      const words = para.split(/(\s+)/); // keep spaces as tokens
      let cur = '';
      const pushCur = () => { lines.push({ t: cur.replace(/\s+$/, ''), w: meas(cur.replace(/\s+$/, '')) }); cur = ''; };
      words.forEach((wd) => {
        if (wd === '') return;
        const test = cur + wd;
        if (meas(test.replace(/\s+$/, '')) <= el.w || cur === '') {
          if (cur === '' && meas(wd) > el.w && !/^\s+$/.test(wd)) {
            // single over-long word: break by characters
            for (const ch of wd) {
              if (meas(cur + ch) > el.w && cur !== '') pushCur();
              cur += ch;
            }
          } else cur = test;
        } else {
          pushCur();
          cur = /^\s+$/.test(wd) ? '' : wd;
        }
      });
      pushCur();
    });
    const lh = el.size * el.lineHeight;
    el._tl = { sig, lines, lh, h: Math.max(lines.length * lh, lh) };
    return el._tl;
  };
  PF.fitText = function (el) { if (el.type === 'text') el.h = PF.layoutText(el).h; };
  PF.fitAllText = function () { if (PF.state.doc) PF.walk(PF.state.doc.elements, (e) => { if (e.type === 'text') PF.fitText(e); }); };

  /* ---------- sizing (handles groups / text / lines) ---------- */
  function scaleChildren(g, sx, sy) {
    g.children.forEach((c) => {
      c.x *= sx; c.y *= sy; c.w *= sx; c.h *= sy;
      if (c.type === 'text') { c.size = Math.max(1, c.size * Math.sqrt(sx * sy)); PF.fitText(c); }
      if (c.type === 'group') scaleChildren(c, sx, sy);
    });
  }
  PF.scaleChildren = scaleChildren;
  /** set the box size of an element, keeping its top-left corner fixed */
  PF.setSize = function (el, w, h) {
    w = Math.max(1, w);
    if (el.type === 'line') { el.w = w; return; }
    if (el.type === 'text') { el.w = w; PF.fitText(el); return; }
    h = Math.max(1, h);
    if (el.type === 'group') scaleChildren(el, w / el.w, h / el.h);
    el.w = w; el.h = h;
  };
})();
