/* PIXEL FORGE — stage.js : the interactive canvas — viewport, selection overlay, tools, snapping,
   inline text editing, image cropping and rulers/guides. */
(function () {
  'use strict';
  const PF = window.PF, S = PF.state, G = PF.geo, R = PF.render;
  const stageEl = PF.$('#stage'), canvas = PF.$('#stage-canvas'), ctx = canvas.getContext('2d');
  const rulerX = PF.$('#ruler-x'), rulerY = PF.$('#ruler-y');
  const V = (PF.view = S.view);
  const ACCENT = '#c6ff3d', MAGENTA = '#ff4fd8', CYAN = '#4cc9f0';
  let W = 0, H = 0, dpr = 1, g = null, hoverId = null, spaceDown = false, mouse = { sx: 0, sy: 0 };
  const pointers = new Map();
  const stage = (PF.stage = { guides: [], previewGuide: null });
  let firstFit = true;

  /* ======================= viewport ======================= */
  const emitView = () => { PF.bus.emit('view'); PF.bus.emit('render'); };
  V.zoom = 0.5; V.x = 0; V.y = 0; V.autoFit = true;
  V.setZoom = function (z, cx, cy) {
    z = PF.clamp(z, 0.02, 16);
    if (cx == null) { cx = W / 2; cy = H / 2; }
    const k = z / V.zoom;
    V.x = cx - (cx - V.x) * k; V.y = cy - (cy - V.y) * k; V.zoom = z; V.autoFit = false;
    emitView();
  };
  V.zoomBy = (f) => V.setZoom(V.zoom * f);
  V.fit = function (pad) {
    if (!S.doc || !W) return;
    pad = pad == null ? (W < 700 ? 24 : 72) : pad;
    const z = PF.clamp(Math.min((W - pad * 2) / S.doc.width, (H - pad * 2) / S.doc.height), 0.02, 8);
    V.zoom = z; V.x = (W - S.doc.width * z) / 2; V.y = (H - S.doc.height * z) / 2; V.autoFit = true;
    emitView();
  };
  V.actual = () => V.setZoom(1);
  V.fitSelection = function () {
    const els = PF.sel.els();
    if (!els.length) return V.fit();
    const b = G.union(els), pad = 80;
    const z = PF.clamp(Math.min((W - pad * 2) / Math.max(b.w, 1), (H - pad * 2) / Math.max(b.h, 1)), 0.02, 8);
    V.zoom = z; V.x = W / 2 - (b.x + b.w / 2) * z; V.y = H / 2 - (b.y + b.h / 2) * z;
    emitView();
  };
  const toDoc = (sx, sy) => ({ x: (sx - V.x) / V.zoom, y: (sy - V.y) / V.zoom });
  const toScreen = (x, y) => ({ x: V.x + x * V.zoom, y: V.y + y * V.zoom });
  stage.toDoc = toDoc; stage.toScreen = toScreen;
  stage.size = () => ({ w: W, h: H });
  stage.docPointFromEvent = function (ev) { const r = canvas.getBoundingClientRect(); return toDoc(ev.clientX - r.left, ev.clientY - r.top); };
  stage.viewCenter = () => toDoc(W / 2, H / 2);

  function resize() {
    const r = stageEl.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nw = Math.max(1, Math.floor(r.width)), nh = Math.max(1, Math.floor(r.height));
    if (nw === W && nh === H) return;
    const first = W === 0;
    W = nw; H = nh;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (S.doc && (first || V.autoFit)) V.fit(); else emitView();
  }
  new ResizeObserver(resize).observe(stageEl);
  PF.bus.on('doc', () => { requestAnimationFrame(() => { resize(); V.fit(); }); });

  /* ======================= selection geometry ======================= */
  function selGeo() {
    const els = PF.sel.els();
    if (!els.length) return null;
    if (els.length === 1) { const e = els[0], c = G.center(e); return { cx: c.x, cy: c.y, w: e.w, h: e.h, rot: e.rotation || 0, els, single: e }; }
    const b = G.union(els);
    return { cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, rot: 0, els, single: null };
  }
  const HANDLES = [['nw', -1, -1], ['n', 0, -1], ['ne', 1, -1], ['e', 1, 0], ['se', 1, 1], ['s', 0, 1], ['sw', -1, 1], ['w', -1, 0]];
  function handleList(geo) {
    const z = V.zoom, sw = geo.w * z, sh = geo.h * z, a = PF.rad(geo.rot);
    const crop = !!S.cropId;
    const out = [];
    HANDLES.forEach((hd) => {
      const [k, hx, hy] = hd;
      if (geo.single && geo.single.type === 'line' && hy !== 0) return;
      if (geo.single && geo.single.type === 'text' && !crop && hx === 0) return;
      if (hx === 0 && sw < 38) return;
      if (hy === 0 && sh < 38 && !(geo.single && geo.single.type === 'line')) return;
      const r = G.rotate((hx * geo.w) / 2, (hy * geo.h) / 2, a);
      out.push({ k, hx, hy, x: V.x + (geo.cx + r.x) * z, y: V.y + (geo.cy + r.y) * z });
    });
    return out;
  }
  function rotateHandle(geo) {
    const z = V.zoom, a = PF.rad(geo.rot);
    const t = G.rotate(0, -geo.h / 2, a), up = G.rotate(0, -1, a);
    return { x: V.x + (geo.cx + t.x) * z + up.x * 30, y: V.y + (geo.cy + t.y) * z + up.y * 30 };
  }
  stage.selectionScreenRect = function () {
    const els = PF.sel.els();
    if (!els.length) return null;
    const b = G.union(els), z = V.zoom;
    return { x: V.x + b.x * z, y: V.y + b.y * z, w: b.w * z, h: b.h * z };
  };
  const canTransform = (geo) => geo && geo.els.some((e) => !e.locked);

  /* ======================= snapping ======================= */
  function targets(excl) {
    const d = S.doc, xs = [], ys = [];
    if (PF.prefs.snapObjects) {
      xs.push(0, d.width / 2, d.width); ys.push(0, d.height / 2, d.height);
      d.elements.forEach((e) => { if (!e.visible || excl.indexOf(e.id) >= 0) return; const b = G.bbox(e); xs.push(b.x, b.x + b.w / 2, b.x + b.w); ys.push(b.y, b.y + b.h / 2, b.y + b.h); });
    }
    if (PF.prefs.guides) d.guides.forEach((gd) => (gd.axis === 'x' ? xs : ys).push(gd.pos));
    return { xs, ys };
  }
  function snap1(vals, list, thr) {
    let best = null;
    vals.forEach((v) => list.forEach((t) => { const d = t - v; if (Math.abs(d) <= thr && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, pos: t }; }));
    return best;
  }
  function gridSnap(v) { const s = PF.prefs.gridSize || 50; return Math.round(v / s) * s - v; }
  function snapPoint(p, T, ev) {
    if (ev && (ev.ctrlKey || ev.metaKey)) { stage.snapLines = []; return p; }
    const thr = 6 / V.zoom, lines = [];
    let x = p.x, y = p.y;
    const sx = snap1([p.x], T.xs, thr), sy = snap1([p.y], T.ys, thr);
    if (sx) { x += sx.d; lines.push({ axis: 'x', pos: sx.pos }); } else if (PF.prefs.snapGrid) x += gridSnap(x);
    if (sy) { y += sy.d; lines.push({ axis: 'y', pos: sy.pos }); } else if (PF.prefs.snapGrid) y += gridSnap(y);
    stage.snapLines = lines;
    return { x, y };
  }
  stage.snapLines = [];

  /* ======================= hit testing ======================= */
  function hitElement(p) {
    const tol = 3 / V.zoom, arr = S.doc.elements;
    for (let i = arr.length - 1; i >= 0; i--) { const e = arr[i]; if (e.visible && !e.locked && G.hit(e, p, tol)) return e; }
    return null;
  }
  function hitHandle(sx, sy) {
    const geo = selGeo();
    if (!geo || !canTransform(geo)) return null;
    const tr = pointers.size && g == null && lastType === 'touch' ? 16 : 9;
    if (!S.cropId) { const r = rotateHandle(geo); if (Math.hypot(sx - r.x, sy - r.y) <= tr + 3) return { k: 'rotate', geo }; }
    const list = handleList(geo);
    for (const h of list) if (Math.abs(sx - h.x) <= tr && Math.abs(sy - h.y) <= tr) return Object.assign({ geo }, h);
    return null;
  }
  function hitGuide(sx, sy) {
    if (!PF.prefs.guides) return -1;
    const gs = S.doc.guides;
    for (let i = 0; i < gs.length; i++) {
      const s = gs[i].axis === 'x' ? V.x + gs[i].pos * V.zoom : V.y + gs[i].pos * V.zoom;
      if (Math.abs((gs[i].axis === 'x' ? sx : sy) - s) <= 3) return i;
    }
    return -1;
  }
  let lastType = 'mouse';

  /* ======================= drawing ======================= */
  let checker = null;
  function checkerPattern() {
    if (checker) return checker;
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 16, 16); x.fillStyle = '#dcdce0'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
    checker = ctx.createPattern(c, 'repeat');
    return checker;
  }

  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#131417'; ctx.fillRect(0, 0, W, H);
    const d = S.doc;
    if (!d) return;
    const z = V.zoom;
    ctx.save();
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * V.x, dpr * V.y);
    // artboard + soft shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 44 * dpr; ctx.shadowOffsetY = 14 * dpr;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, d.width, d.height);
    ctx.restore();
    if (d.bg.type === 'transparent') {
      const pat = checkerPattern();
      try { pat.setTransform(new DOMMatrix().scale(1 / z, 1 / z)); } catch (e) { /* older browsers: pattern scales with zoom */ }
      ctx.fillStyle = pat; ctx.fillRect(0, 0, d.width, d.height);
    }
    R.renderDoc(ctx, d, { scale: z * dpr, editingId: S.editingId });
    // grid
    if (PF.prefs.grid) {
      const gs = PF.prefs.gridSize || 50;
      if (gs * z >= 6) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, d.width, d.height); ctx.clip();
        ctx.lineWidth = 1 / z;
        for (let x = 0, i = 0; x <= d.width; x += gs, i++) { ctx.strokeStyle = i % 5 ? 'rgba(120,120,130,.22)' : 'rgba(120,120,130,.45)'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, d.height); ctx.stroke(); }
        for (let y = 0, i = 0; y <= d.height; y += gs, i++) { ctx.strokeStyle = i % 5 ? 'rgba(120,120,130,.22)' : 'rgba(120,120,130,.45)'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(d.width, y); ctx.stroke(); }
        ctx.restore();
      }
    }
    // crop ghost: whole image dimmed outside the crop frame
    if (S.cropId) drawCropGhost();
    ctx.restore();
    drawOverlay(d);
  }
  const schedule = PF.raf(draw);
  PF.bus.on('render', schedule);
  PF.bus.on('prefs', schedule);

  function cropInfo(el) {
    const c = el.crop, fullW = el.w / c.w, fullH = el.h / c.h;
    const vfx = el.flipX ? 1 - c.x - c.w : c.x, vfy = el.flipY ? 1 - c.y - c.h : c.y;
    return { fullW, fullH, fullLeft: -el.w / 2 - vfx * fullW, fullTop: -el.h / 2 - vfy * fullH };
  }
  function drawCropGhost() {
    const el = PF.findEl(S.cropId);
    if (!el || el.type !== 'image') return;
    const a = PF.assets.get(el.assetId);
    if (!a || !a.img) return;
    const info = cropInfo(el);
    ctx.save();
    ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
    if (el.rotation) ctx.rotate(PF.rad(el.rotation));
    ctx.beginPath();
    ctx.rect(info.fullLeft, info.fullTop, info.fullW, info.fullH);
    ctx.rect(-el.w / 2, -el.h / 2, el.w, el.h);
    ctx.clip('evenodd');
    ctx.globalAlpha = 0.42;
    ctx.translate(info.fullLeft + info.fullW / 2, info.fullTop + info.fullH / 2);
    ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
    ctx.drawImage(a.img, -info.fullW / 2, -info.fullH / 2, info.fullW, info.fullH);
    ctx.restore();
  }

  function outline(el, color, dashed, width) {
    const cs = G.corners(el).map((p) => toScreen(p.x, p.y));
    ctx.beginPath(); ctx.moveTo(cs[0].x, cs[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(cs[i].x, cs[i].y); ctx.closePath();
    ctx.strokeStyle = color; ctx.lineWidth = width || 1.25; ctx.setLineDash(dashed ? [5, 4] : []); ctx.stroke(); ctx.setLineDash([]);
  }
  function square(x, y, s, fill, stroke) { ctx.beginPath(); ctx.rect(x - s / 2, y - s / 2, s, s); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }

  function drawOverlay(d) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // user guides
    if (PF.prefs.guides) {
      ctx.lineWidth = 1; ctx.strokeStyle = CYAN;
      d.guides.forEach((gd) => { ctx.beginPath(); if (gd.axis === 'x') { const x = Math.round(V.x + gd.pos * V.zoom) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, H); } else { const y = Math.round(V.y + gd.pos * V.zoom) + 0.5; ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); });
    }
    if (stage.previewGuide) {
      const pg = stage.previewGuide; ctx.strokeStyle = CYAN; ctx.setLineDash([4, 4]); ctx.beginPath();
      if (pg.axis === 'x') { const x = V.x + pg.pos * V.zoom; ctx.moveTo(x, 0); ctx.lineTo(x, H); } else { const y = V.y + pg.pos * V.zoom; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    // hover
    if (hoverId && !g && S.tool === 'select' && !PF.sel.has(hoverId)) { const he = PF.findEl(hoverId); if (he) outline(he, 'rgba(198,255,61,.75)', false, 1.5); }
    // selection
    const geo = selGeo();
    if (geo && S.tool !== 'hand') {
      const moving = g && (g.type === 'move');
      geo.els.forEach((e) => outline(e, e.locked ? 'rgba(255,255,255,.55)' : ACCENT, e.locked, 1.25));
      if (geo.els.length > 1) {
        const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toScreen(geo.cx + (a * geo.w) / 2, geo.cy + (b * geo.h) / 2));
        ctx.beginPath(); ctx.moveTo(cs[0].x, cs[0].y); cs.slice(1).forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath();
        ctx.strokeStyle = 'rgba(198,255,61,.5)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      }
      if (S.cropId) drawCropFrame(geo);
      if (canTransform(geo) && !moving && S.editingId == null) {
        if (!S.cropId) {
          const top = toScreen(geo.cx + G.rotate(0, -geo.h / 2, PF.rad(geo.rot)).x, geo.cy + G.rotate(0, -geo.h / 2, PF.rad(geo.rot)).y), rh = rotateHandle(geo);
          ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(rh.x, rh.y); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1; ctx.stroke();
          ctx.beginPath(); ctx.arc(rh.x, rh.y, 6, 0, 7); ctx.fillStyle = '#16171a'; ctx.fill(); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.beginPath(); ctx.arc(rh.x, rh.y, 2, 0, 7); ctx.fillStyle = ACCENT; ctx.fill();
        }
        handleList(geo).forEach((h) => square(h.x, h.y, S.cropId ? 11 : 9, S.cropId ? ACCENT : '#ffffff', S.cropId ? '#16171a' : '#16171a'));
      }
    }
    // smart guides
    if (stage.snapLines.length && g) {
      ctx.lineWidth = 1; ctx.strokeStyle = MAGENTA;
      stage.snapLines.forEach((l) => { ctx.beginPath(); if (l.axis === 'x') { const x = Math.round(V.x + l.pos * V.zoom) + 0.5; ctx.moveTo(x, V.y - 8); ctx.lineTo(x, V.y + d.height * V.zoom + 8); } else { const y = Math.round(V.y + l.pos * V.zoom) + 0.5; ctx.moveTo(V.x - 8, y); ctx.lineTo(V.x + d.width * V.zoom + 8, y); } ctx.stroke(); });
    }
    // marquee
    if (g && g.type === 'marquee') {
      const a = toScreen(Math.min(g.start.x, g.cur.x), Math.min(g.start.y, g.cur.y)), b = toScreen(Math.max(g.start.x, g.cur.x), Math.max(g.start.y, g.cur.y));
      ctx.fillStyle = 'rgba(198,255,61,.08)'; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.strokeStyle = ACCENT; ctx.lineWidth = 1; ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x, b.y - a.y);
    }
    // measurement pill
    if (g && g.label) {
      ctx.font = '600 11px "Hanken Grotesk", system-ui, sans-serif';
      const tw = ctx.measureText(g.label).width + 14, x = PF.clamp(mouse.sx + 14, 4, W - tw - 4), y = PF.clamp(mouse.sy + 18, 4, H - 26);
      ctx.fillStyle = '#16171a'; ctx.strokeStyle = ACCENT; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, tw, 22, 6) : ctx.rect(x, y, tw, 22); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f2f3f5'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(g.label, x + 7, y + 11);
    }
  }
  function drawCropFrame(geo) {
    const el = geo.single; if (!el) return;
    const cs = G.corners(el).map((p) => toScreen(p.x, p.y));
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const t = i / 3, mix = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      let a = mix(cs[0], cs[1]), b = mix(cs[3], cs[2]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      a = mix(cs[0], cs[3]); b = mix(cs[1], cs[2]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cs[0].x, cs[0].y); for (let i = 1; i < 4; i++) ctx.lineTo(cs[i].x, cs[i].y); ctx.closePath();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }

  /* ======================= cursors ======================= */
  const CUR = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
  function cursorFor(h) {
    if (h.k === 'rotate') return 'grab';
    const ang = PF.deg(Math.atan2(h.hy, h.hx)) + h.geo.rot;
    return CUR[((Math.round((((ang % 180) + 180) % 180) / 45) % 4) + 4) % 4];
  }
  function setCursor(c) { if (canvas.style.cursor !== c) canvas.style.cursor = c; }

  /* ======================= gestures ======================= */
  function evPos(e) { const r = canvas.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; }

  function onDown(e) {
    lastType = e.pointerType;
    const { sx, sy } = evPos(e); mouse = { sx, sy };
    if (S.editingId) endTextEdit();
    pointers.set(e.pointerId, { sx, sy });
    canvas.setPointerCapture(e.pointerId);
    if (pointers.size === 2) { startPinch(); return; }
    if (pointers.size > 2) return;
    if (!S.doc) return;
    const p = toDoc(sx, sy);

    if (e.button === 1 || spaceDown || S.tool === 'hand') { g = { type: 'pan', sx, sy, vx: V.x, vy: V.y }; setCursor('grabbing'); return; }
    if (e.button === 2) { const he = hitElement(p); if (he && !PF.sel.has(he.id)) PF.sel.set([he.id]); return; }
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    if (['rect', 'ellipse', 'line', 'polygon', 'star', 'text'].indexOf(S.tool) >= 0) { startDraw(p, e); return; }

    /* crop mode */
    if (S.cropId) {
      const el = PF.findEl(S.cropId);
      const hh = hitHandle(sx, sy);
      if (el && hh) { startCrop(el, hh, p); return; }
      if (el) {
        const l = G.toLocal(el, p), info = cropInfo(el);
        const inFull = l.x >= info.fullLeft && l.x <= info.fullLeft + info.fullW && l.y >= info.fullTop && l.y <= info.fullTop + info.fullH;
        if (inFull) { startCrop(el, null, p); return; }
      }
      exitCrop();
    }

    /* transform handles */
    const hh = hitHandle(sx, sy);
    if (hh) { if (hh.k === 'rotate') startRotate(p); else startResize(hh, p); return; }

    /* guides */
    const gi = hitGuide(sx, sy);
    if (gi >= 0) { g = { type: 'guide-move', idx: gi }; return; }

    /* elements */
    const hit = hitElement(p);
    if (hit) {
      const multi = e.shiftKey || e.ctrlKey || e.metaKey;
      if (multi) { PF.sel.toggle(hit.id); if (!PF.sel.has(hit.id)) return; }
      else if (!PF.sel.has(hit.id)) PF.sel.set([hit.id]);
      startMove(p, hit, multi);
      return;
    }
    /* empty space → marquee */
    const keep = e.shiftKey ? PF.sel.ids() : [];
    if (!e.shiftKey) PF.sel.clear();
    g = { type: 'marquee', start: p, cur: p, keep };
  }

  function onMove(e) {
    const { sx, sy } = evPos(e); mouse = { sx, sy };
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { sx, sy });
    if (g && g.type === 'pinch') { movePinch(); return; }
    if (!S.doc) return;
    const p = toDoc(sx, sy);
    if (!g) { hover(sx, sy, p, e); return; }
    switch (g.type) {
      case 'pan': V.x = g.vx + (sx - g.sx); V.y = g.vy + (sy - g.sy); V.autoFit = false; emitView(); break;
      case 'move': moveGesture(p, e); break;
      case 'resize': resizeSingle(p, e); break;
      case 'resize-multi': resizeMulti(p, e); break;
      case 'rotate': rotateGesture(p, e); break;
      case 'draw': drawGesture(p, e); break;
      case 'marquee': marqueeGesture(p); break;
      case 'crop': cropGesture(p, e); break;
      case 'guide-move': { const gd = S.doc.guides[g.idx]; if (gd) { gd.pos = Math.round(gd.axis === 'x' ? p.x : p.y); PF.bus.emit('render'); } break; }
    }
  }

  function onUp(e) {
    pointers.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch (er) { /* not captured */ }
    if (!g) return;
    const t = g;
    if (t.type === 'pinch') { if (pointers.size < 2) g = null; return; }
    g = null; stage.snapLines = [];
    switch (t.type) {
      case 'move':
        if (t.moved) PF.commit();
        else if (t.clickSelect && !t.shift) PF.sel.set([t.clickSelect]);
        break;
      case 'resize': case 'resize-multi': case 'rotate': case 'crop': if (t.changed) { PF.fitAllText(); PF.commit(); } break;
      case 'draw': finishDraw(t); break;
      case 'marquee': break;
      case 'guide-move': {
        const gd = S.doc.guides[t.idx], r = canvas.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (gd && !inside) S.doc.guides.splice(t.idx, 1);
        PF.commit(); break;
      }
    }
    PF.bus.emit('render'); PF.bus.emit('inspector');
    updateHoverCursor();
  }
  function onCancel(e) { pointers.delete(e.pointerId); if (g && g.type !== 'pinch') { g = null; stage.snapLines = []; PF.bus.emit('render'); } }

  function hover(sx, sy, p, e) {
    if (e.pointerType === 'touch') return;
    if (spaceDown || S.tool === 'hand') { setCursor('grab'); return; }
    if (S.tool !== 'select') { setCursor(S.tool === 'text' ? 'text' : 'crosshair'); return; }
    const hh = hitHandle(sx, sy);
    if (hh) { setCursor(cursorFor(hh)); if (hoverId) { hoverId = null; PF.bus.emit('render'); } return; }
    if (hitGuide(sx, sy) >= 0) { const gd = S.doc.guides[hitGuide(sx, sy)]; setCursor(gd.axis === 'x' ? 'col-resize' : 'row-resize'); return; }
    const he = hitElement(p), id = he ? he.id : null;
    if (id !== hoverId) { hoverId = id; PF.bus.emit('render'); }
    setCursor(S.cropId ? 'move' : he ? 'move' : 'default');
  }
  function updateHoverCursor() { setCursor(S.tool === 'select' ? 'default' : S.tool === 'hand' ? 'grab' : 'crosshair'); }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('pointerleave', () => { if (hoverId && !g) { hoverId = null; PF.bus.emit('render'); } });
  PF.bus.on('tool', updateHoverCursor);

  /* ----- move ----- */
  function startMove(p, hit, multi) {
    const els = PF.sel.els().filter((x) => !x.locked);
    if (!els.length) return;
    g = { type: 'move', start: p, items: els.map((x) => ({ el: x, x: x.x, y: x.y })), box: G.union(els), moved: false, dup: false, targets: targets(els.map((x) => x.id)), clickSelect: hit.id, shift: !!multi };
  }
  function moveGesture(p, e) {
    let dx = p.x - g.start.x, dy = p.y - g.start.y;
    if (!g.moved) { if (Math.hypot(dx, dy) * V.zoom < 3) return; g.moved = true; if (e.altKey && !g.dup) altDuplicate(); }
    if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
    let lines = [];
    if (!(e.ctrlKey || e.metaKey)) {
      const b = g.box, thr = 6 / V.zoom, nx = b.x + dx, ny = b.y + dy;
      const sx = snap1([nx, nx + b.w / 2, nx + b.w], g.targets.xs, thr), sy = snap1([ny, ny + b.h / 2, ny + b.h], g.targets.ys, thr);
      if (sx) { dx += sx.d; lines.push({ axis: 'x', pos: sx.pos }); } else if (PF.prefs.snapGrid) dx += gridSnap(nx);
      if (sy) { dy += sy.d; lines.push({ axis: 'y', pos: sy.pos }); } else if (PF.prefs.snapGrid) dy += gridSnap(ny);
    }
    stage.snapLines = lines;
    g.items.forEach((it) => { it.el.x = it.x + dx; it.el.y = it.y + dy; });
    g.label = null;
    PF.changed();
  }
  function altDuplicate() {
    const copies = g.items.map((it) => { const c = PF.cloneEl(it.el); c.x = it.x; c.y = it.y; return c; });
    // originals stay behind; the clones become the dragged items
    const arr = S.doc.elements;
    g.items.forEach((it, i) => { const idx = arr.indexOf(it.el); arr.splice(idx + 1, 0, copies[i]); });
    const orig = g.items;
    g.items = copies.map((c, i) => ({ el: c, x: orig[i].x, y: orig[i].y }));
    orig.forEach((it) => { it.el.x = it.x; it.el.y = it.y; });
    S.selection = copies.map((c) => c.id);
    g.dup = true;
    PF.bus.emit('layers'); PF.bus.emit('selection');
  }

  /* ----- resize (single element, rotation aware) ----- */
  function startResize(h) {
    const els = PF.sel.els().filter((x) => !x.locked);
    if (!els.length) return;
    if (els.length === 1) {
      const el = els[0];
      g = { type: 'resize', el, hx: h.hx, hy: h.hy, c0: G.center(el), rot: el.rotation || 0, w0: el.w, h0: el.h, size0: el.size, ch0: el.children ? PF.clone(el.children) : null, targets: targets([el.id]), changed: false };
    } else {
      const box = G.union(els);
      g = { type: 'resize-multi', hx: h.hx, hy: h.hy, box, changed: false, targets: targets(els.map((x) => x.id)), items: els.map((x) => ({ el: x, cx: x.x + x.w / 2, cy: x.y + x.h / 2, w: x.w, h: x.h, size: x.size, ch0: x.children ? PF.clone(x.children) : null })) };
    }
  }
  function resizeSingle(p, e) {
    const el = g.el, hx = g.hx, hy = g.hy, a = PF.rad(g.rot);
    const unrotated = Math.abs(g.rot % 90) < 0.01;
    const pp = unrotated ? snapPoint(p, g.targets, e) : p;
    const l = G.rotate(pp.x - g.c0.x, pp.y - g.c0.y, -a);
    let x1 = -g.w0 / 2, x2 = g.w0 / 2, y1 = -g.h0 / 2, y2 = g.h0 / 2;
    if (hx === 1) x2 = l.x; if (hx === -1) x1 = l.x; if (hy === 1) y2 = l.y; if (hy === -1) y1 = l.y;
    if (e.altKey) { if (hx === 1) x1 = -x2; if (hx === -1) x2 = -x1; if (hy === 1) y1 = -y2; if (hy === -1) y2 = -y1; }
    let nw = x2 - x1, nh = y2 - y1;
    const isText = el.type === 'text', isLine = el.type === 'line';
    const corner = hx !== 0 && hy !== 0;
    const lock = corner && (el.lockAspect !== e.shiftKey) || isText && corner;
    if (lock && g.w0 > 0 && g.h0 > 0) {
      const s = Math.max(Math.abs(nw) / g.w0, Math.abs(nh) / g.h0);
      nw = g.w0 * s; nh = g.h0 * s;
    }
    nw = Math.max(isText ? 20 : 2, Math.abs(nw)); nh = isLine ? 0 : Math.max(2, Math.abs(nh));
    // apply to element
    if (isText) {
      if (corner) el.size = Math.max(4, g.size0 * (nw / g.w0));
      el.w = nw; PF.fitText(el); nh = el.h;
    } else if (el.type === 'group') {
      el.children = PF.clone(g.ch0); PF.scaleChildren(el, nw / g.w0, nh / g.h0); el.w = nw; el.h = nh;
    } else { el.w = nw; el.h = nh; }
    // re-anchor: keep the opposite edge (or centre with Alt) fixed in world space
    let ax = e.altKey ? 0 : hx === 1 ? -g.w0 / 2 : hx === -1 ? g.w0 / 2 : 0;
    let ay = e.altKey ? 0 : hy === 1 ? -g.h0 / 2 : hy === -1 ? g.h0 / 2 : 0;
    if (hx === 0) ax = 0; if (hy === 0) ay = 0;
    // local centre of the new box relative to old centre
    let lcx = hx === 0 ? 0 : ax + (hx === 1 ? nw / 2 : -nw / 2);
    let lcy = hy === 0 ? (isText && !e.altKey ? (nh - g.h0) / 2 : 0) : ay + (hy === 1 ? nh / 2 : -nh / 2);
    if (e.altKey) { lcx = 0; lcy = 0; }
    const wc = G.rotate(lcx, lcy, a);
    const cx = g.c0.x + wc.x, cy = g.c0.y + wc.y;
    el.x = cx - el.w / 2; el.y = cy - el.h / 2;
    g.changed = true;
    g.label = Math.round(el.w) + ' × ' + Math.round(el.h);
    PF.changed();
  }
  function resizeMulti(p, e) {
    const b = g.box, hx = g.hx, hy = g.hy, pp = snapPoint(p, g.targets, e);
    let x1 = b.x, x2 = b.x + b.w, y1 = b.y, y2 = b.y + b.h;
    if (hx === 1) x2 = pp.x; if (hx === -1) x1 = pp.x; if (hy === 1) y2 = pp.y; if (hy === -1) y1 = pp.y;
    let sx = hx ? (x2 - x1) / b.w : 1, sy = hy ? (y2 - y1) / b.h : 1;
    sx = Math.max(0.02, sx); sy = Math.max(0.02, sy);
    if (hx && hy && e.shiftKey) { const s = Math.max(sx, sy); sx = sy = s; }
    const nx = hx === -1 ? b.x + b.w - b.w * sx : b.x, ny = hy === -1 ? b.y + b.h - b.h * sy : b.y;
    g.items.forEach((it) => {
      const el = it.el, cx = nx + (it.cx - b.x) * sx, cy = ny + (it.cy - b.y) * sy;
      if (el.type === 'text') { el.size = Math.max(4, it.size * Math.sqrt(sx * sy)); el.w = Math.max(20, it.w * sx); PF.fitText(el); }
      else if (el.type === 'group') { el.children = PF.clone(it.ch0); PF.scaleChildren(el, sx, sy); el.w = it.w * sx; el.h = it.h * sy; }
      else { el.w = Math.max(1, it.w * sx); el.h = el.type === 'line' ? 0 : Math.max(1, it.h * sy); }
      el.x = cx - el.w / 2; el.y = cy - el.h / 2;
    });
    g.changed = true;
    g.label = Math.round(b.w * sx) + ' × ' + Math.round(b.h * sy);
    PF.changed();
  }

  /* ----- rotate ----- */
  function startRotate(p) {
    const els = PF.sel.els().filter((x) => !x.locked);
    if (!els.length) return;
    const b = G.union(els), c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    g = { type: 'rotate', c, a0: Math.atan2(p.y - c.y, p.x - c.x), items: els.map((x) => { const ec = G.center(x); return { el: x, rot: x.rotation || 0, cx: ec.x, cy: ec.y }; }), changed: false };
  }
  function rotateGesture(p, e) {
    let d = PF.deg(Math.atan2(p.y - g.c.y, p.x - g.c.x) - g.a0);
    if (g.items.length === 1) {
      let r = g.items[0].rot + d;
      if (e.shiftKey) r = Math.round(r / 15) * 15;
      else { const near = Math.round(r / 45) * 45; if (Math.abs(near - r) < 2.5) r = near; }
      d = r - g.items[0].rot;
    } else if (e.shiftKey) d = Math.round(d / 15) * 15;
    g.items.forEach((it) => {
      it.el.rotation = PF.round(PF.normDeg(it.rot + d), 2);
      if (g.items.length > 1) { const r = G.rotate(it.cx - g.c.x, it.cy - g.c.y, PF.rad(d)); it.el.x = g.c.x + r.x - it.el.w / 2; it.el.y = g.c.y + r.y - it.el.h / 2; }
    });
    g.changed = true;
    g.label = Math.round(PF.normDeg(g.items[0].rot + d)) + '°';
    PF.changed();
  }

  /* ----- create (draw) ----- */
  function startDraw(p, e) {
    const T = targets([]);
    const sp = snapPoint(p, T, e);
    const k = Math.max(0.35, Math.min(1, S.doc.width / 1080));
    const props = { x: sp.x, y: sp.y, w: 0, h: 0 };
    let el;
    if (S.tool === 'text') { el = PF.makeEl('text', { x: sp.x, y: sp.y, size: Math.round(72 * k), w: Math.round(520 * k), text: 'Add your text' }); }
    else if (S.tool === 'line') { el = PF.makeEl('line', props); el.w = 0; el.h = 0; }
    else if (S.tool === 'polygon') el = PF.makeEl('polygon', props);
    else if (S.tool === 'star') el = PF.makeEl('star', props);
    else el = PF.makeEl(S.tool, props);
    S.doc.elements.push(el);
    S.selection = [el.id];
    g = { type: 'draw', el, start: sp, tool: S.tool, dragged: false, targets: T };
    PF.bus.emit('layers'); PF.bus.emit('selection');
  }
  function drawGesture(p, e) {
    const el = g.el, s = g.start, pp = snapPoint(p, g.targets, e);
    if (Math.hypot(pp.x - s.x, pp.y - s.y) * V.zoom > 3) g.dragged = true;
    if (!g.dragged) return;
    if (g.tool === 'text') { el.w = Math.max(40, pp.x - s.x); PF.fitText(el); PF.changed(); g.label = Math.round(el.w) + ' px'; return; }
    if (g.tool === 'line') {
      let dx = pp.x - s.x, dy = pp.y - s.y, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      if (e.shiftKey) { ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12); dx = Math.cos(ang) * len; dy = Math.sin(ang) * len; }
      el.w = len; el.h = 0; el.rotation = PF.round(PF.deg(ang), 2);
      el.x = s.x + dx / 2 - len / 2; el.y = s.y + dy / 2;
      g.label = Math.round(len) + ' px';
    } else {
      let dx = pp.x - s.x, dy = pp.y - s.y;
      if (e.shiftKey) { const m = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; }
      if (e.altKey) { el.x = s.x - Math.abs(dx); el.y = s.y - Math.abs(dy); el.w = Math.abs(dx) * 2; el.h = Math.abs(dy) * 2; }
      else { el.x = Math.min(s.x, s.x + dx); el.y = Math.min(s.y, s.y + dy); el.w = Math.abs(dx); el.h = Math.abs(dy); }
      g.label = Math.round(el.w) + ' × ' + Math.round(el.h);
    }
    PF.changed();
  }
  function finishDraw(t) {
    const el = t.el, k = Math.max(0.35, Math.min(1, S.doc.width / 1080));
    if (!t.dragged || (t.tool !== 'line' && t.tool !== 'text' && (el.w < 4 || el.h < 4)) || (t.tool === 'line' && el.w < 4)) {
      if (t.tool === 'line') { el.w = 320 * k; el.h = 0; el.x = t.start.x; el.y = t.start.y; el.rotation = 0; }
      else if (t.tool !== 'text') { el.w = (t.tool === 'rect' ? 300 : 240) * k; el.h = (t.tool === 'rect' ? 220 : 240) * k; el.x = t.start.x - el.w / 2; el.y = t.start.y - el.h / 2; }
    }
    PF.setTool('select');
    PF.structure();
    if (t.tool === 'text') { PF.commit(); startTextEdit(el, true); return; }
    PF.commit();
  }

  /* ----- marquee ----- */
  function marqueeGesture(p) {
    g.cur = p;
    const r = { x: Math.min(g.start.x, p.x), y: Math.min(g.start.y, p.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) };
    const ids = S.doc.elements.filter((e) => e.visible && !e.locked && G.rectsIntersect(G.bbox(e), r)).map((e) => e.id);
    PF.sel.set(Array.from(new Set(g.keep.concat(ids))));
    PF.bus.emit('render');
  }

  /* ----- pinch zoom / two-finger pan ----- */
  function pinchInfo() { const a = Array.from(pointers.values()); return { d: Math.hypot(a[0].sx - a[1].sx, a[0].sy - a[1].sy), mx: (a[0].sx + a[1].sx) / 2, my: (a[0].sy + a[1].sy) / 2 }; }
  function startPinch() { g = Object.assign({ type: 'pinch' }, pinchInfo()); }
  function movePinch() {
    if (pointers.size < 2) return;
    const n = pinchInfo();
    V.x += n.mx - g.mx; V.y += n.my - g.my;
    const k = PF.clamp(V.zoom * (n.d / (g.d || 1)), 0.02, 16) / V.zoom;
    V.x = n.mx - (n.mx - V.x) * k; V.y = n.my - (n.my - V.y) * k; V.zoom *= k;
    g.d = n.d; g.mx = n.mx; g.my = n.my; V.autoFit = false;
    emitView();
  }

  /* ======================= crop mode ======================= */
  stage.enterCrop = function (el) {
    el = el || PF.sel.els()[0];
    if (!el || el.type !== 'image') { PF.toast('Select an image to crop it.', 'info'); return; }
    if (el.locked) { PF.toast('Unlock the image to crop it.', 'info'); return; }
    PF.setTool('select');
    S.cropId = el.id; PF.sel.set([el.id]);
    PF.bus.emit('selection'); PF.bus.emit('render');
  };
  function exitCrop() { if (!S.cropId) return; S.cropId = null; PF.commit(); PF.bus.emit('selection'); PF.bus.emit('render'); }
  stage.exitCrop = exitCrop;
  function startCrop(el, h, p) {
    const info = cropInfo(el);
    g = { type: 'crop', el, mode: h ? 'handle' : 'pan', hx: h ? h.hx : 0, hy: h ? h.hy : 0, c0: G.center(el), rot: el.rotation || 0, w0: el.w, h0: el.h, info, start: G.toLocal(el, p), changed: false };
  }
  function cropGesture(p) {
    const el = g.el, a = PF.rad(g.rot), info = g.info, min = 16;
    const l = G.rotate(p.x - g.c0.x, p.y - g.c0.y, -a);
    let left = -g.w0 / 2, right = g.w0 / 2, top = -g.h0 / 2, bottom = g.h0 / 2, fl = info.fullLeft, ft = info.fullTop;
    if (g.mode === 'pan') {
      fl = PF.clamp(info.fullLeft + (l.x - g.start.x), right - info.fullW, left);
      ft = PF.clamp(info.fullTop + (l.y - g.start.y), bottom - info.fullH, top);
    } else {
      if (g.hx === -1) left = PF.clamp(l.x, info.fullLeft, right - min);
      if (g.hx === 1) right = PF.clamp(l.x, left + min, info.fullLeft + info.fullW);
      if (g.hy === -1) top = PF.clamp(l.y, info.fullTop, bottom - min);
      if (g.hy === 1) bottom = PF.clamp(l.y, top + min, info.fullTop + info.fullH);
    }
    const nw = right - left, nh = bottom - top;
    const cw = nw / info.fullW, ch = nh / info.fullH, vfx = (left - fl) / info.fullW, vfy = (top - ft) / info.fullH;
    el.crop = { w: cw, h: ch, x: PF.clamp(el.flipX ? 1 - vfx - cw : vfx, 0, 1), y: PF.clamp(el.flipY ? 1 - vfy - ch : vfy, 0, 1) };
    const wc = G.rotate((left + right) / 2, (top + bottom) / 2, a);
    el.w = nw; el.h = nh; el.x = g.c0.x + wc.x - nw / 2; el.y = g.c0.y + wc.y - nh / 2;
    g.changed = true; g.label = Math.round(nw) + ' × ' + Math.round(nh);
    PF.changed();
  }

  /* ======================= inline text editing ======================= */
  let editor = null;
  function positionEditor() {
    if (!editor) return;
    const el = PF.findEl(S.editingId);
    if (!el) return;
    const z = V.zoom, st = editor.style;
    st.left = V.x + el.x * z + 'px'; st.top = V.y + el.y * z + 'px';
    st.width = el.w * z + 'px'; st.height = el.h * z + 'px';
    st.fontFamily = PF.fonts.stack(el.family); st.fontSize = el.size * z + 'px'; st.fontWeight = el.weight;
    st.fontStyle = el.italic ? 'italic' : 'normal'; st.lineHeight = el.size * el.lineHeight * z + 'px';
    st.letterSpacing = (el.spacing || 0) * z + 'px'; st.textAlign = el.align; st.textTransform = el.upper ? 'uppercase' : 'none';
    st.textDecoration = el.underline ? 'underline' : 'none';
    st.color = el.fill.type === 'none' ? '#888' : el.fill.color;
    st.transform = 'rotate(' + (el.rotation || 0) + 'deg) scale(' + (el.flipX ? -1 : 1) + ',' + (el.flipY ? -1 : 1) + ')';
  }
  function startTextEdit(el, selectAll) {
    if (!el || el.type !== 'text' || el.locked) return;
    endTextEdit();
    PF.setTool('select');
    S.editingId = el.id; PF.sel.set([el.id]);
    editor = document.createElement('textarea');
    editor.className = 'text-editor'; editor.spellcheck = false; editor.value = el.text;
    editor.setAttribute('aria-label', 'Edit text');
    stageEl.appendChild(editor);
    positionEditor();
    PF.bus.emit('render');
    editor.focus();
    if (selectAll) editor.select();
    editor.addEventListener('input', () => { el.text = editor.value; PF.fitText(el); positionEditor(); PF.changed(); PF.bus.emit('layers'); });
    editor.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') editor.blur(); });
    editor.addEventListener('blur', endTextEdit);
  }
  function endTextEdit() {
    if (!editor) return;
    const ta = editor; editor = null;
    const id = S.editingId; S.editingId = null;
    ta.remove();
    const el = PF.findEl(id);
    if (el && !String(el.text).trim()) { S.doc.elements = S.doc.elements.filter((x) => x !== el); S.selection = S.selection.filter((x) => x !== id); }
    PF.structure(); PF.commit();
  }
  stage.startTextEdit = startTextEdit; stage.endTextEdit = endTextEdit;
  PF.bus.on('view', positionEditor);
  canvas.addEventListener('dblclick', (e) => {
    if (!S.doc || S.tool !== 'select') return;
    const { sx, sy } = evPos(e), p = toDoc(sx, sy), el = hitElement(p);
    if (!el) return;
    if (el.type === 'text') startTextEdit(el, false);
    else if (el.type === 'image') stage.enterCrop(el);
  });

  /* ======================= wheel, keys, drop, context menu ======================= */
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { sx, sy } = evPos(e);
    if (e.ctrlKey || e.metaKey) V.setZoom(V.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0022)), sx, sy);
    else { V.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX; V.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY; V.autoFit = false; emitView(); }
  }, { passive: false });

  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !typing() && !spaceDown) { spaceDown = true; setCursor('grab'); if (e.target === document.body || stageEl.contains(e.target)) e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; updateHoverCursor(); } });
  stage.cancelGesture = function () { if (g) { g = null; stage.snapLines = []; PF.bus.emit('render'); return true; } return false; };
  stage.isBusy = () => !!g;

  stageEl.addEventListener('dragover', (e) => {
    const t = e.dataTransfer && Array.from(e.dataTransfer.types || []);
    if (t && (t.indexOf('Files') >= 0 || t.indexOf('application/x-pf-asset') >= 0)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; stageEl.classList.add('drop'); }
  });
  stageEl.addEventListener('dragleave', () => stageEl.classList.remove('drop'));
  stageEl.addEventListener('drop', async (e) => {
    e.preventDefault(); stageEl.classList.remove('drop');
    if (!S.doc) return;
    const at = stage.docPointFromEvent(e);
    const aid = e.dataTransfer.getData('application/x-pf-asset');
    if (aid) { const a = await PF.assets.ensure(aid); if (a) PF.ops.insertImage(a, at); return; }
    if (e.dataTransfer.files && e.dataTransfer.files.length) PF.ops.importFiles(e.dataTransfer.files, at);
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (!S.doc) return;
    PF.ui.canvasMenu(e.clientX, e.clientY);
  });

  /* ======================= rulers & guides ======================= */
  const RULER = 22;
  function niceStep(z) {
    const steps = [1, 2, 5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000];
    for (const s of steps) if (s * z >= 56) return s;
    return 10000;
  }
  function drawRuler(cv, horiz) {
    const r = cv.getBoundingClientRect(), w = Math.floor(r.width), h = Math.floor(r.height);
    if (!w || !h) return;
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#1a1b1e'; c.fillRect(0, 0, w, h);
    if (!S.doc) return;
    const z = V.zoom, off = horiz ? V.x : V.y, len = horiz ? w : h;
    const step = niceStep(z), sub = step >= 10 ? 10 : step >= 5 ? 5 : 2, minor = step / sub;
    const start = Math.floor((0 - off) / z / minor) * minor, end = (len - off) / z;
    // selection band
    const els = PF.sel.els();
    if (els.length) {
      const b = G.union(els), a0 = (horiz ? b.x : b.y) * z + off, a1 = a0 + (horiz ? b.w : b.h) * z;
      c.fillStyle = 'rgba(198,255,61,.16)';
      if (horiz) c.fillRect(a0, 0, a1 - a0, h); else c.fillRect(0, a0, w, a1 - a0);
    }
    c.strokeStyle = '#5d606b'; c.fillStyle = '#9a9da8'; c.font = '10px "Hanken Grotesk", system-ui, sans-serif'; c.lineWidth = 1; c.textBaseline = 'top';
    for (let v = start; v <= end + minor; v += minor) {
      const pos = Math.round(v * z + off) + 0.5, major = Math.abs(v / step - Math.round(v / step)) < 1e-6;
      c.beginPath();
      if (horiz) { c.moveTo(pos, h); c.lineTo(pos, major ? 4 : h - 6); } else { c.moveTo(w, pos); c.lineTo(major ? 4 : w - 6, pos); }
      c.stroke();
      if (major) {
        const label = String(Math.round(v));
        if (horiz) c.fillText(label, pos + 3, 2);
        else { c.save(); c.translate(3, pos + 3); c.rotate(-Math.PI / 2); c.textBaseline = 'top'; c.fillText(label, -c.measureText(label).width - 2, -2); c.restore(); }
      }
    }
    // doc bounds markers
    c.strokeStyle = ACCENT; c.beginPath();
    [0, horiz ? S.doc.width : S.doc.height].forEach((v) => { const pos = Math.round(v * z + off) + 0.5; if (horiz) { c.moveTo(pos, 0); c.lineTo(pos, h); } else { c.moveTo(0, pos); c.lineTo(w, pos); } });
    c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
  }
  const drawRulers = PF.raf(() => { if (PF.prefs.rulers) { drawRuler(rulerX, true); drawRuler(rulerY, false); } });
  ['view', 'render', 'prefs', 'doc'].forEach((ev) => PF.bus.on(ev, drawRulers));
  window.addEventListener('resize', drawRulers);

  function startRulerGuide(axis, e) {
    if (!S.doc) return;
    e.preventDefault();
    const move = (ev) => {
      const r = canvas.getBoundingClientRect();
      const pos = axis === 'x' ? (ev.clientX - r.left - V.x) / V.zoom : (ev.clientY - r.top - V.y) / V.zoom;
      stage.previewGuide = { axis, pos: Math.round(pos) };
      PF.bus.emit('render');
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      const pg = stage.previewGuide; stage.previewGuide = null;
      const r = canvas.getBoundingClientRect();
      const inside = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      if (pg && inside) { S.doc.guides.push({ axis, pos: pg.pos }); PF.setPref('guides', true); PF.commit(); }
      PF.bus.emit('render');
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    move(e);
  }
  rulerX.addEventListener('pointerdown', (e) => startRulerGuide('y', e)); // top ruler → horizontal guide
  rulerY.addEventListener('pointerdown', (e) => startRulerGuide('x', e)); // left ruler → vertical guide
  PF.RULER_SIZE = RULER;

  stage.redraw = draw;
})();
