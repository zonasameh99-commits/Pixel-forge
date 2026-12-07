/* PIXEL FORGE — util.js : namespace, tiny helpers, geometry, events, icons */
(function () {
  'use strict';
  const PF = (window.PF = window.PF || {});

  /* ---------- basics ---------- */
  PF.uid = (p = 'e') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  PF.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  PF.round = (v, d = 2) => { const m = Math.pow(10, d); return Math.round(v * m) / m; };
  PF.clone = (o) => JSON.parse(JSON.stringify(o));
  PF.$ = (s, r) => (r || document).querySelector(s);
  PF.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  PF.rad = (d) => (d * Math.PI) / 180;
  PF.deg = (r) => (r * 180) / Math.PI;
  PF.normDeg = (d) => { d = d % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return d; };

  /** Tiny hyperscript: h('div', {class:'x', onclick:fn, style:{}}, child, ...) */
  PF.h = function (tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected' || k === 'multiple') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  };

  PF.debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = (...a) => { clearTimeout(t); fn(...a); }; d.cancel = () => clearTimeout(t); return d; };
  PF.raf = (fn) => { let q = false; return () => { if (q) return; q = true; requestAnimationFrame(() => { q = false; fn(); }); }; };

  /* ---------- event bus ---------- */
  const handlers = {};
  PF.bus = {
    on(evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return fn; },
    off(evt, fn) { handlers[evt] = (handlers[evt] || []).filter((f) => f !== fn); },
    emit(evt, data) { (handlers[evt] || []).slice().forEach((f) => { try { f(data); } catch (e) { console.error('[bus:' + evt + ']', e); } }); },
  };

  /* ---------- files ---------- */
  PF.download = function (blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
  };
  PF.readDataURL = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error || new Error('Could not read file')); r.readAsDataURL(file); });
  PF.readText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error || new Error('Could not read file')); r.readAsText(file); });
  PF.loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Image failed to load')); i.src = src; });
  PF.canvasToBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));
  PF.slug = (s) => (s || 'design').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'design';
  PF.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  PF.timeAgo = function (ts) {
    const s = Math.max(1, (Date.now() - ts) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago';
    return new Date(ts).toLocaleDateString();
  };

  /* ---------- color ---------- */
  PF.normHex = function (v) {
    v = String(v || '').trim();
    if (/^#?[0-9a-f]{3}$/i.test(v)) { v = v.replace('#', ''); v = '#' + v.split('').map((c) => c + c).join(''); }
    else if (/^#?[0-9a-f]{6}$/i.test(v)) v = '#' + v.replace('#', '');
    else return null;
    return v.toLowerCase();
  };
  PF.hexToRgb = (hex) => { const n = parseInt((PF.normHex(hex) || '#000000').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  PF.rgba = (hex, a) => { const c = PF.hexToRgb(hex || '#000000'); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };

  /* ---------- geometry ---------- */
  const G = (PF.geo = {});
  G.rotate = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; };
  G.center = (el) => ({ x: el.x + el.w / 2, y: el.y + el.h / 2 });
  /** four world corners TL, TR, BR, BL */
  G.corners = function (el) {
    const c = G.center(el), a = PF.rad(el.rotation || 0), hw = el.w / 2, hh = el.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map((p) => { const r = G.rotate(p[0], p[1], a); return { x: c.x + r.x, y: c.y + r.y }; });
  };
  G.bbox = function (el) {
    const cs = G.corners(el);
    const xs = cs.map((p) => p.x), ys = cs.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  G.union = function (els) {
    if (!els.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    els.forEach((e) => { const b = G.bbox(e); x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.w); y2 = Math.max(y2, b.y + b.h); });
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  };
  /** world point -> element-local coords relative to element centre (unrotated axes) */
  G.toLocal = function (el, p) {
    const c = G.center(el);
    return G.rotate(p.x - c.x, p.y - c.y, -PF.rad(el.rotation || 0));
  };
  G.hit = function (el, p, tol) {
    const l = G.toLocal(el, p), hw = el.w / 2, hh = el.h / 2;
    if (el.type === 'line') return Math.abs(l.x) <= hw + tol && Math.abs(l.y) <= Math.max(hh, ((el.stroke && el.stroke.width) || 2) / 2) + tol;
    if (el.type === 'ellipse') { const a = hw + tol, b = hh + tol; return a > 0 && b > 0 && (l.x * l.x) / (a * a) + (l.y * l.y) / (b * b) <= 1; }
    return Math.abs(l.x) <= hw + tol && Math.abs(l.y) <= hh + tol;
  };
  G.rectsIntersect = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;

  /* ---------- icons (24px stroke set, drawn for this project) ---------- */
  const I = {
    select: '<path d="M5.5 3.5l13 6.3-5.7 1.9-2 5.9z"/>',
    hand: '<path d="M8 13V6.5a1.5 1.5 0 013 0V11m0-1V4.5a1.5 1.5 0 013 0V11m0-3.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-.5a6 6 0 01-4.7-2.3L4 14.8a1.5 1.5 0 012.4-1.7L8 15"/>',
    text: '<path d="M5 7V4.5h14V7M12 4.5V20M9 20h6"/>',
    rect: '<rect x="4" y="5.5" width="16" height="13" rx="1.5"/>',
    ellipse: '<circle cx="12" cy="12" r="8"/>',
    line: '<path d="M5 19L19 5"/>',
    polygon: '<path d="M12 3.5l8 5.8-3 9.2H7l-3-9.2z"/>',
    star: '<path d="M12 3.5l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.3 6.6 20.3l1.1-6.1L3.2 9.9l6.1-.8z"/>',
    arrow: '<path d="M4 9.5h9V5l7 7-7 7v-4.5H4z"/>',
    heart: '<path d="M12 20.5C5 15.5 3 12 3 8.8 3 6.2 5 4.2 7.4 4.2c1.9 0 3.5 1 4.6 2.8 1.1-1.8 2.7-2.8 4.6-2.8C19 4.2 21 6.2 21 8.8c0 3.2-2 6.7-9 11.7z"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-5 4 4 3-3 4 4"/>',
    crop: '<path d="M6 2.5v14a2 2 0 002 2h13.5M2.5 6H16a2 2 0 012 2v13.5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 000 11H13"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    download: '<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    grid: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/>',
    ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
    magnet: '<path d="M6 3v8a6 6 0 0012 0V3h-4v8a2 2 0 01-4 0V3zM6 7h4M14 7h4"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeOff: '<path d="M3 3l18 18M10 6a9 9 0 012-.5C18 5.5 21.5 12 21.5 12a16 16 0 01-3.2 4M6.2 7.6A16 16 0 002.5 12S6 18.5 12 18.5a9 9 0 004-1"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 017.5-1.9"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7.5a2 2 0 002 2h2.5"/>',
    group: '<rect x="3.5" y="3.5" width="9" height="9" rx="1.5"/><rect x="11.5" y="11.5" width="9" height="9" rx="1.5"/>',
    ungroup: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M14 6h5M6 14v5" stroke-dasharray="2 2"/>',
    layers: '<path d="M12 3.5l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5M3 16.5l9 5 9-5"/>',
    shapes: '<rect x="3.5" y="12.5" width="8" height="8" rx="1.5"/><circle cx="16.5" cy="16.5" r="4"/><path d="M12 3.5l4.5 7.5h-9z"/>',
    folder: '<path d="M3 6.5A1.5 1.5 0 014.5 5H9l2 2.5h8.5A1.5 1.5 0 0121 9v9.5a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 18.5z"/>',
    home: '<path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.2-1.5 2.3M12 17v.2"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    flipH: '<path d="M12 3v18M8 7L3 12l5 5zM16 7l5 5-5 5z"/>',
    flipV: '<path d="M3 12h18M7 8l5-5 5 5zM7 16l5 5 5-5z"/>',
    front: '<rect x="8.5" y="8.5" width="12" height="12" rx="1.5"/><path d="M15.5 8.5V4.5h-12v12h5"/>',
    back: '<rect x="3.5" y="3.5" width="12" height="12" rx="1.5"/><path d="M8.5 15.5v5h12v-12h-5"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    chevDown: '<path d="M6 9l6 6 6-6"/>',
    alignL: '<path d="M4 3v18"/><rect x="7" y="6" width="13" height="4" rx="1"/><rect x="7" y="14" width="8" height="4" rx="1"/>',
    alignCH: '<path d="M12 3v18"/><rect x="5" y="6" width="14" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>',
    alignR: '<path d="M20 3v18"/><rect x="4" y="6" width="13" height="4" rx="1"/><rect x="9" y="14" width="8" height="4" rx="1"/>',
    alignT: '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="13" rx="1"/><rect x="14" y="7" width="4" height="8" rx="1"/>',
    alignCV: '<path d="M3 12h18"/><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>',
    alignB: '<path d="M3 20h18"/><rect x="6" y="4" width="4" height="13" rx="1"/><rect x="14" y="9" width="4" height="8" rx="1"/>',
    distH: '<path d="M4 3v18M20 3v18"/><rect x="9.5" y="7" width="5" height="10" rx="1"/>',
    distV: '<path d="M3 4h18M3 20h18"/><rect x="7" y="9.5" width="10" height="5" rx="1"/>',
    bold: '<path d="M7 4.5h6a3.5 3.5 0 010 7H7zM7 11.5h7a3.5 3.5 0 010 8H7z"/>',
    italic: '<path d="M10 4.5h8M6 19.5h8M14.5 4.5L9.5 19.5"/>',
    underline: '<path d="M7 4v7a5 5 0 0010 0V4M5 20h14"/>',
    caps: '<path d="M3 19l4.5-12L12 19M4.8 15h5.4M14 19V9.5M14 9.5h3.5a2 2 0 010 4H14M17.5 13.5a2.2 2.2 0 010 4.5H14"/>',
    tl: '<path d="M4 6h16M4 10.5h10M4 15h16M4 19.5h10"/>',
    tc: '<path d="M4 6h16M7 10.5h10M4 15h16M7 19.5h10"/>',
    tr: '<path d="M4 6h16M10 10.5h10M4 15h16M10 19.5h10"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.1M9 10h.1M12 10h.1M15 10h.1M18 10h.1M7 14h10"/>',
    template: '<rect x="3.5" y="3.5" width="17" height="6" rx="1.5"/><rect x="3.5" y="12.5" width="7" height="8" rx="1.5"/><rect x="13.5" y="12.5" width="7" height="8" rx="1.5"/>',
    upload: '<path d="M12 16V5m0 0L8 9m4-4l4 4M5 20h14"/>',
    rotate: '<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.3-1.6-1.3-2.8 0-1 .8-1.7 1.9-1.7h2.2a3.9 3.9 0 003.9-3.9C20.5 6.7 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.4" r="1"/><circle cx="15" cy="7.8" r="1"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  };
  PF.icon = function (name, size) {
    const s = size || 18;
    return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[name] || '') + '</svg>';
  };
  PF.iconEl = function (name, size) { const s = document.createElement('span'); s.className = 'ico'; s.innerHTML = PF.icon(name, size); return s; };
})();
