/* PIXEL FORGE — ops.js : high-level editing operations (add, delete, group, align, clipboard …) */
(function () {
  'use strict';
  const PF = window.PF, S = PF.state, G = PF.geo;
  const ops = (PF.ops = {});
  const doc = () => S.doc;
  const selEls = () => PF.sel.els().filter(Boolean);
  const unlockedSel = () => selEls().filter((e) => !e.locked);

  /* ---------- add / remove ---------- */
  ops.add = function (el, o) {
    o = o || {};
    doc().elements.push(el);
    if (o.select !== false) S.selection = [el.id];
    PF.structure();
    PF.commit();
    return el;
  };
  ops.center = function (el) { el.x = (doc().width - el.w) / 2; el.y = (doc().height - el.h) / 2; };

  ops.insertShape = function (kind, o) {
    o = o || {};
    const defs = {
      rect: { w: 360, h: 260 }, rounded: { type: 'rect', w: 360, h: 260, radius: 48 }, ellipse: { w: 280, h: 280 },
      triangle: { type: 'polygon', sides: 3, w: 300, h: 260 }, diamond: { type: 'polygon', sides: 4, w: 280, h: 280 },
      pentagon: { type: 'polygon', sides: 5, w: 280, h: 270 }, hexagon: { type: 'polygon', sides: 6, w: 300, h: 270 },
      star: { type: 'star', points: 5, w: 300, h: 285 }, burst: { type: 'star', points: 16, inner: 0.82, w: 300, h: 300 },
      arrow: { w: 360, h: 220 }, heart: { w: 300, h: 270 }, line: { w: 360, h: 0 },
    };
    const d = Object.assign({}, defs[kind] || {});
    const type = d.type || (defs[kind] ? kind : 'rect');
    delete d.type;
    const names = { rounded: 'Rounded rectangle', triangle: 'Triangle', diamond: 'Diamond', pentagon: 'Pentagon', hexagon: 'Hexagon', burst: 'Burst' };
    if (names[kind]) d.name = names[kind];
    const el = PF.makeEl(type, d);
    const sc = Math.min(1, doc().width / 1400 * 1.6, doc().height / 1400 * 1.6);
    if (sc < 1) { el.w *= sc; if (el.h) el.h *= sc; }
    ops.center(el);
    if (o.at) { el.x = o.at.x - el.w / 2; el.y = o.at.y - el.h / 2; }
    PF.setTool('select');
    return ops.add(el);
  };

  ops.insertText = function (preset) {
    const P = {
      heading: { text: 'Add a heading', size: 110, weight: 800, w: 640 },
      sub: { text: 'Add a subheading', size: 60, weight: 600, w: 560 },
      body: { text: 'Write something short and useful here. Double-click to edit.', size: 34, weight: 400, w: 520, lineHeight: 1.4 },
    };
    const p = Object.assign({}, P[preset || 'heading']);
    const k = Math.min(1, Math.max(0.35, doc().width / 1080));
    p.size = Math.round(p.size * k); p.w = Math.round(Math.min(p.w * k, doc().width * 0.9));
    const el = PF.makeEl('text', p);
    ops.center(el);
    PF.setTool('select');
    ops.add(el);
    return el;
  };

  ops.insertImage = function (asset, at) {
    const maxW = doc().width * 0.7, maxH = doc().height * 0.7;
    const k = Math.min(1, maxW / asset.w, maxH / asset.h);
    const el = PF.makeEl('image', { assetId: asset.id, name: asset.name || 'Image', w: Math.round(asset.w * k), h: Math.round(asset.h * k) });
    ops.center(el);
    if (at) { el.x = at.x - el.w / 2; el.y = at.y - el.h / 2; }
    PF.setTool('select');
    return ops.add(el);
  };

  /** import image Files (file picker, drag & drop or paste) */
  ops.importFiles = async function (files, at) {
    const list = Array.from(files || []).filter((f) => /^image\//.test(f.type));
    if (!list.length) { if (files && files.length) PF.toast('Only image files can be imported here.', 'error'); return; }
    for (const f of list) {
      try { const a = await PF.assets.fromFile(f); ops.insertImage(a, at); }
      catch (e) { PF.toast(e.message || 'Could not import image', 'error'); }
    }
    if (list.length) PF.toast(list.length === 1 ? 'Image added' : list.length + ' images added', 'success');
  };

  ops.remove = function () {
    const ids = unlockedSel().map((e) => e.id);
    if (!ids.length) { if (selEls().length) PF.toast('Unlock the layer to delete it.', 'info'); return; }
    doc().elements = doc().elements.filter((e) => ids.indexOf(e.id) < 0);
    S.selection = [];
    PF.structure(); PF.commit();
  };

  ops.duplicate = function (offset) {
    const els = selEls();
    if (!els.length) return;
    const off = offset == null ? 24 : offset, copies = [];
    els.forEach((e) => {
      const c = PF.cloneEl(e); c.x += off; c.y += off; c.locked = false;
      if (c.type !== 'text' || c.nameAuto === false) c.name = PF.elName(e) + ' copy';
      copies.push(c);
    });
    // insert each copy directly above its original
    copies.forEach((c, i) => { const idx = doc().elements.indexOf(els[i]); doc().elements.splice(idx + 1, 0, c); });
    S.selection = copies.map((c) => c.id);
    PF.structure(); PF.commit();
  };

  /* ---------- clipboard ---------- */
  const CLIP_KEY = 'pixelforge.clipboard';
  ops.copy = function () {
    const els = selEls();
    if (!els.length) return false;
    const data = JSON.stringify(els.map((e) => { const c = PF.clone(e); delete c._tl; return c; }));
    S.clipboard = data;
    try { localStorage.setItem(CLIP_KEY, data); } catch (e) { /* ignore */ }
    return true;
  };
  ops.cut = function () { if (ops.copy()) ops.remove(); };
  ops.paste = function () {
    let data = S.clipboard;
    if (!data) { try { data = localStorage.getItem(CLIP_KEY); } catch (e) { data = null; } }
    if (!data) return false;
    let arr; try { arr = JSON.parse(data); } catch (e) { return false; }
    ops.pasteElements(arr, 28);
    return true;
  };
  ops.pasteElements = function (arr, off) {
    const copies = arr.map((o) => { const c = PF.cloneEl(o); c.x += off; c.y += off; c.locked = false; return c; });
    copies.forEach((c) => doc().elements.push(c));
    S.selection = copies.map((c) => c.id);
    if (copies.length && ops._pasteCount++ > 6) ops._pasteCount = 0;
    PF.fitAllText(); PF.structure(); PF.commit();
    // keep successive pastes cascading
    S.clipboard = JSON.stringify(copies.map((c) => { const k = PF.clone(c); delete k._tl; return k; }));
    try { localStorage.setItem(CLIP_KEY, S.clipboard); } catch (e) { /* ignore */ }
  };
  ops._pasteCount = 0;

  /* ---------- grouping ---------- */
  ops.group = function () {
    const els = unlockedSel();
    if (els.length < 2) { PF.toast('Select two or more layers to group.', 'info'); return; }
    const arr = doc().elements;
    els.sort((a, b) => arr.indexOf(a) - arr.indexOf(b));
    const b = G.union(els);
    const topIdx = arr.indexOf(els[els.length - 1]);
    const g = PF.makeEl('group', { x: b.x, y: b.y, w: b.w, h: b.h, name: 'Group' });
    els.forEach((e) => { arr.splice(arr.indexOf(e), 1); e.x -= b.x; e.y -= b.y; g.children.push(e); });
    const insertAt = Math.min(arr.length, topIdx - els.length + 1);
    arr.splice(insertAt, 0, g);
    S.selection = [g.id];
    PF.structure(); PF.commit();
  };

  /** convert a group's children back to document coordinates */
  function releaseChildren(g) {
    const gc = G.center(g), a = PF.rad(g.rotation || 0);
    return g.children.map((c) => {
      let lx = c.x + c.w / 2 - g.w / 2, ly = c.y + c.h / 2 - g.h / 2, rot = c.rotation || 0;
      if (g.flipX) { lx = -lx; rot = -rot; c.flipX = !c.flipX; }
      if (g.flipY) { ly = -ly; rot = -rot; c.flipY = !c.flipY; }
      const r = G.rotate(lx, ly, a);
      c.x = gc.x + r.x - c.w / 2; c.y = gc.y + r.y - c.h / 2;
      c.rotation = PF.normDeg(rot + (g.rotation || 0));
      c.opacity = c.opacity * g.opacity;
      return c;
    });
  }
  ops.ungroup = function () {
    const groups = unlockedSel().filter((e) => e.type === 'group');
    if (!groups.length) return;
    const arr = doc().elements, ids = [];
    groups.forEach((g) => {
      const idx = arr.indexOf(g), kids = releaseChildren(g);
      arr.splice(idx, 1, ...kids);
      kids.forEach((k) => ids.push(k.id));
    });
    S.selection = ids;
    PF.structure(); PF.commit();
  };

  /* ---------- z-order ---------- */
  ops.order = function (kind) {
    const arr = doc().elements, els = selEls();
    if (!els.length) return;
    els.sort((a, b) => arr.indexOf(a) - arr.indexOf(b));
    if (kind === 'front') { els.forEach((e) => arr.splice(arr.indexOf(e), 1)); arr.push(...els); }
    else if (kind === 'back') { els.forEach((e) => arr.splice(arr.indexOf(e), 1)); arr.unshift(...els); }
    else if (kind === 'forward') {
      for (let i = els.length - 1; i >= 0; i--) { const idx = arr.indexOf(els[i]); if (idx < arr.length - 1 && els.indexOf(arr[idx + 1]) < 0) { arr[idx] = arr[idx + 1]; arr[idx + 1] = els[i]; } }
    } else if (kind === 'backward') {
      for (let i = 0; i < els.length; i++) { const idx = arr.indexOf(els[i]); if (idx > 0 && els.indexOf(arr[idx - 1]) < 0) { arr[idx] = arr[idx - 1]; arr[idx - 1] = els[i]; } }
    }
    PF.structure(); PF.commit();
  };
  /** drag-reorder in the layers panel: move `id` before/after `targetId` in the stack */
  ops.moveLayer = function (id, targetId, after) {
    const arr = doc().elements, el = PF.findEl(id);
    if (!el || id === targetId) return;
    arr.splice(arr.indexOf(el), 1);
    let ti = arr.findIndex((e) => e.id === targetId);
    if (ti < 0) { arr.push(el); } else arr.splice(after ? ti + 1 : ti, 0, el); // panel shows top-first, so "after" in array = visually above
    PF.structure(); PF.commit();
  };

  /* ---------- alignment ---------- */
  ops.align = function (kind) {
    const els = unlockedSel();
    if (!els.length) return;
    const ref = els.length === 1 ? { x: 0, y: 0, w: doc().width, h: doc().height } : G.union(els);
    els.forEach((e) => {
      const b = G.bbox(e);
      if (kind === 'left') e.x += ref.x - b.x;
      else if (kind === 'centerH') e.x += ref.x + ref.w / 2 - (b.x + b.w / 2);
      else if (kind === 'right') e.x += ref.x + ref.w - (b.x + b.w);
      else if (kind === 'top') e.y += ref.y - b.y;
      else if (kind === 'middle') e.y += ref.y + ref.h / 2 - (b.y + b.h / 2);
      else if (kind === 'bottom') e.y += ref.y + ref.h - (b.y + b.h);
    });
    PF.changed(); PF.commit();
  };
  ops.distribute = function (axis) {
    const els = unlockedSel();
    if (els.length < 3) { PF.toast('Select three or more layers to distribute.', 'info'); return; }
    const hz = axis === 'h';
    const items = els.map((e) => ({ e, b: G.bbox(e) })).sort((a, b) => (hz ? a.b.x - b.b.x : a.b.y - b.b.y));
    const first = items[0].b, last = items[items.length - 1].b;
    const total = items.reduce((s, i) => s + (hz ? i.b.w : i.b.h), 0);
    const span = hz ? last.x + last.w - first.x : last.y + last.h - first.y;
    const gap = (span - total) / (items.length - 1);
    let pos = hz ? first.x : first.y;
    items.forEach((i) => { const cur = hz ? i.b.x : i.b.y; if (hz) i.e.x += pos - cur; else i.e.y += pos - cur; pos += (hz ? i.b.w : i.b.h) + gap; });
    PF.changed(); PF.commit();
  };

  ops.flip = function (axis) {
    const els = unlockedSel();
    if (!els.length) return;
    els.forEach((e) => { if (axis === 'h') e.flipX = !e.flipX; else e.flipY = !e.flipY; });
    PF.changed(); PF.commit();
  };
  ops.toggleLock = function () {
    const els = selEls(); if (!els.length) return;
    const v = !els.every((e) => e.locked);
    els.forEach((e) => { e.locked = v; });
    PF.structure(); PF.commit();
    PF.toast(v ? 'Layer locked' : 'Layer unlocked', 'info', 1400);
  };
  ops.toggleVisible = function () {
    const els = selEls(); if (!els.length) return;
    const v = !els.every((e) => e.visible);
    els.forEach((e) => { e.visible = v; });
    PF.structure(); PF.commit();
  };
  ops.nudge = function (dx, dy) {
    const els = unlockedSel(); if (!els.length) return;
    els.forEach((e) => { e.x += dx; e.y += dy; });
    PF.changed();
    clearTimeout(ops._nt); ops._nt = setTimeout(PF.commit, 350);
  };
  ops.selectAll = function () { PF.sel.set(doc().elements.filter((e) => e.visible && !e.locked).map((e) => e.id)); };

  /* ---------- reusable library (saved elements) ---------- */
  ops.saveToLibrary = async function () {
    const els = selEls();
    if (!els.length) { PF.toast('Select something to save to your library.', 'info'); return; }
    const b = G.union(els);
    const items = els.map((e) => { const c = PF.clone(e); delete c._tl; c.x -= b.x; c.y -= b.y; return c; });
    const tmp = { width: Math.ceil(b.w), height: Math.ceil(b.h), bg: { type: 'transparent' }, elements: items };
    await PF.assets.preload({ elements: items, bg: {} });
    const thumb = PF.render.thumbnail(tmp, 160, 160).toDataURL('image/png');
    await PF.db.put('library', { id: PF.uid('l'), name: PF.elName(els[0]) + (els.length > 1 ? ' +' + (els.length - 1) : ''), items, w: b.w, h: b.h, thumb, createdAt: Date.now() });
    PF.bus.emit('library');
    PF.toast('Saved to your asset library', 'success');
  };
  ops.insertFromLibrary = function (rec) {
    const k = PF.clone(rec.items).map((o) => PF.cloneEl(o));
    const ox = (doc().width - rec.w) / 2, oy = (doc().height - rec.h) / 2;
    k.forEach((c) => { c.x += ox; c.y += oy; doc().elements.push(c); });
    S.selection = k.map((c) => c.id);
    PF.fitAllText(); PF.structure(); PF.commit();
  };
})();
