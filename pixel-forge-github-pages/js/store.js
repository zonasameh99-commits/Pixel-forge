/* PIXEL FORGE — store.js : centralized state, preferences, selection, undo/redo history */
(function () {
  'use strict';
  const PF = window.PF;

  /* ---------- preferences (LocalStorage) ---------- */
  const PREF_KEY = 'pixelforge.prefs.v1';
  const defaults = { grid: false, snapGrid: false, snapObjects: true, rulers: true, guides: true, gridSize: 50, onboarded: false, lastProject: null, recentColors: [], palettes: [] };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { saved = {}; }
  PF.prefs = Object.assign({}, defaults, saved);
  PF.setPref = function (key, val) {
    PF.prefs[key] = val;
    try { localStorage.setItem(PREF_KEY, JSON.stringify(PF.prefs)); } catch (e) { /* storage full or blocked */ }
    PF.bus.emit('prefs', key);
  };

  /* ---------- state ---------- */
  const S = (PF.state = {
    doc: null,
    selection: [],      // ids of selected top-level elements
    tool: 'select',     // select | hand | text | rect | ellipse | line | polygon | star
    view: { zoom: 1, x: 0, y: 0 }, // x,y = screen position of document origin
    cropId: null,       // element id currently in crop mode
    editingId: null,    // text element being edited inline
    saveStatus: 'saved',
    clipboard: null,
  });

  /* ---------- document factory ---------- */
  PF.newDoc = function (o) {
    o = o || {};
    const now = Date.now();
    return {
      id: o.id || PF.uid('p'),
      name: o.name || 'Untitled design',
      width: o.width || 1080,
      height: o.height || 1080,
      bg: o.bg || { type: 'solid', color: '#ffffff', color2: '#c6ff3d', angle: 135, assetId: null, fit: 'cover' },
      elements: o.elements || [],
      guides: o.guides || [],
      palette: o.palette || ['#c6ff3d', '#16171a', '#ffffff', '#ff5d73', '#4cc9f0', '#ffd166'],
      createdAt: o.createdAt || now,
      updatedAt: o.updatedAt || now,
    };
  };

  /* ---------- lookup ---------- */
  PF.findEl = (id) => (S.doc ? S.doc.elements.find((e) => e.id === id) : null);

  /* ---------- selection ---------- */
  PF.sel = {
    ids: () => S.selection.slice(),
    els: () => S.selection.map(PF.findEl).filter(Boolean),
    has: (id) => S.selection.indexOf(id) >= 0,
    set(ids) {
      ids = ids.filter((id) => PF.findEl(id));
      const same = ids.length === S.selection.length && ids.every((v, i) => v === S.selection[i]);
      if (S.cropId && ids[0] !== S.cropId) S.cropId = null;
      if (same) return;
      S.selection = ids;
      PF.bus.emit('selection');
      PF.bus.emit('render');
    },
    add(id) { if (!PF.sel.has(id)) PF.sel.set(S.selection.concat(id)); },
    toggle(id) { PF.sel.set(PF.sel.has(id) ? S.selection.filter((x) => x !== id) : S.selection.concat(id)); },
    clear() { PF.sel.set([]); },
  };

  /* ---------- change notifications ---------- */
  /** a live property changed (geometry, colours…): redraw canvas + refresh inspector values */
  PF.changed = function () {
    PF.bus.emit('render');
    PF.bus.emit('inspector');
  };
  /** the element list/structure changed: rebuild layers + inspector too */
  PF.structure = function () {
    S.selection = S.selection.filter((id) => PF.findEl(id));
    if (S.cropId && !PF.findEl(S.cropId)) S.cropId = null;
    PF.bus.emit('layers');
    PF.bus.emit('selection');
    PF.bus.emit('render');
  };

  /* ---------- history (snapshot based) ---------- */
  const H = (PF.history = { stack: [], idx: -1, limit: 120 });
  function serialize() {
    const d = S.doc;
    return JSON.stringify({ width: d.width, height: d.height, bg: d.bg, elements: d.elements, guides: d.guides, palette: d.palette });
  }
  function restore(json) {
    const o = JSON.parse(json);
    Object.assign(S.doc, o);
    S.cropId = null; S.editingId = null;
    PF.fitAllText && PF.fitAllText();
    PF.structure();
    PF.bus.emit('doc-props');
  }
  H.reset = function () { H.stack = [serialize()]; H.idx = 0; PF.bus.emit('history'); };
  H.push = function () {
    const s = serialize();
    if (s === H.stack[H.idx]) return false;
    H.stack.length = H.idx + 1;
    H.stack.push(s);
    if (H.stack.length > H.limit) H.stack.shift();
    H.idx = H.stack.length - 1;
    return true;
  };
  H.canUndo = () => H.idx > 0;
  H.canRedo = () => H.idx < H.stack.length - 1;
  H.undo = function () { if (!H.canUndo()) return false; H.idx--; restore(H.stack[H.idx]); S.doc.updatedAt = Date.now(); markDirty(); PF.bus.emit('history'); return true; };
  H.redo = function () { if (!H.canRedo()) return false; H.idx++; restore(H.stack[H.idx]); S.doc.updatedAt = Date.now(); markDirty(); PF.bus.emit('history'); return true; };

  function markDirty() { S.saveStatus = 'dirty'; PF.bus.emit('save-status'); PF.bus.emit('autosave'); }

  /** Record the current document state as one undoable step and schedule an autosave. */
  PF.commit = function () {
    if (!S.doc) return;
    if (H.push()) { S.doc.updatedAt = Date.now(); markDirty(); PF.bus.emit('history'); }
  };
  /** run a mutation, notify listeners, and commit it as one undo step */
  PF.mutate = function (fn, structural) {
    fn();
    if (structural) PF.structure(); else PF.changed();
    PF.commit();
  };

  PF.loadDoc = function (doc) {
    S.doc = doc;
    S.selection = []; S.cropId = null; S.editingId = null;
    PF.fitAllText && PF.fitAllText();
    H.reset();
    S.saveStatus = 'saved';
    PF.bus.emit('doc');
    PF.bus.emit('layers');
    PF.bus.emit('selection');
    PF.bus.emit('save-status');
    PF.bus.emit('render');
  };

  PF.setTool = function (t) {
    if (S.tool === t) return;
    S.tool = t;
    if (t !== 'select') S.cropId = null;
    PF.bus.emit('tool');
    PF.bus.emit('render');
  };
})();
