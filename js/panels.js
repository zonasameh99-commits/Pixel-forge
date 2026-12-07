/* PIXEL FORGE — panels.js : tool rail, top bar, menus, layers / elements / assets panels, floating controls */
(function () {
  'use strict';
  const PF = window.PF, h = PF.h, S = PF.state, ui = PF.ui, ops = PF.ops, $ = PF.$;
  const k = ui.k;

  /* ======================= helpers ======================= */
  PF.pickImage = function () {
    const inp = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
    inp.addEventListener('change', () => { if (inp.files.length) ops.importFiles(inp.files); inp.remove(); });
    document.body.appendChild(inp); inp.click();
  };
  /** apply a colour to the selection's fill (or the canvas background when nothing is selected) */
  PF.applyColor = function (hex) {
    const els = PF.sel.els().filter((e) => !e.locked && e.type !== 'group' && e.type !== 'image');
    if (els.length) {
      els.forEach((e) => { if (e.type === 'line') e.stroke.color = hex; else { if (e.fill.type === 'none') e.fill.type = 'solid'; e.fill.color = hex; } });
      PF.structure(); PF.commit();
    } else if (!PF.sel.ids().length) {
      S.doc.bg.type = S.doc.bg.type === 'transparent' || S.doc.bg.type === 'image' ? 'solid' : S.doc.bg.type; S.doc.bg.color = hex;
      PF.changed(); PF.bus.emit('inspector-rebuild'); PF.commit();
    } else { PF.toast('This layer has no fill colour to change.', 'info'); return; }
    const rc = [hex].concat(PF.prefs.recentColors.filter((c) => c !== hex)).slice(0, 12);
    PF.setPref('recentColors', rc);
  };

  /* ======================= tool rail ======================= */
  const TOOLS = [
    { id: 'select', icon: 'select', label: 'Select', key: 'V' },
    { id: 'hand', icon: 'hand', label: 'Hand (pan)', key: 'H' },
    { sep: 1 },
    { id: 'text', icon: 'text', label: 'Text', key: 'T' },
    { id: 'rect', icon: 'rect', label: 'Rectangle', key: 'R' },
    { id: 'ellipse', icon: 'ellipse', label: 'Ellipse', key: 'O' },
    { id: 'line', icon: 'line', label: 'Line', key: 'L' },
    { id: 'polygon', icon: 'polygon', label: 'Polygon', key: 'P' },
    { id: 'star', icon: 'star', label: 'Star', key: 'S' },
    { sep: 1 },
    { id: 'image', icon: 'image', label: 'Add image', key: 'I', action: () => PF.pickImage() },
    { id: 'crop', icon: 'crop', label: 'Crop image', key: 'C', action: () => PF.stage.enterCrop() },
  ];
  PF.TOOLS = TOOLS;
  const rail = $('#toolrail');
  TOOLS.forEach((t) => {
    if (t.sep) { rail.appendChild(h('div', { class: 'rail-sep' })); return; }
    const b = h('button', { class: 'tool', dataset: { tool: t.id }, html: PF.icon(t.icon, 20), onclick: () => (t.action ? t.action() : PF.setTool(t.id)) });
    ui.tip(b, t.label, t.key, 'right');
    rail.appendChild(b);
  });
  PF.bus.on('tool', () => PF.$$('.tool', rail).forEach((b) => b.classList.toggle('active', b.dataset.tool === S.tool)));
  PF.bus.emit('tool');

  /* ======================= top bar ======================= */
  const nameInput = $('#project-name'), saveStatus = $('#save-status');
  nameInput.addEventListener('change', () => {
    const v = nameInput.value.trim() || 'Untitled design';
    S.doc.name = v; nameInput.value = v; PF.commitMeta && PF.commitMeta();
  });
  nameInput.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') nameInput.blur(); });
  PF.bus.on('doc', () => { nameInput.value = S.doc.name; });
  PF.bus.on('meta', () => { if (S.doc) nameInput.value = S.doc.name; });

  function updateSaveStatus() {
    const st = S.saveStatus;
    saveStatus.className = 'save-status ' + st;
    saveStatus.textContent = st === 'saved' ? 'Saved' : st === 'saving' ? 'Saving…' : st === 'error' ? 'Not saved' : 'Unsaved changes';
    saveStatus.title = st === 'saved' && S.doc ? 'Last saved ' + PF.timeAgo(S.doc.updatedAt) : '';
  }
  PF.bus.on('save-status', updateSaveStatus);

  const undoBtn = ui.tip($('#btn-undo'), 'Undo', k('mod+Z')), redoBtn = ui.tip($('#btn-redo'), 'Redo', k('mod+shift+Z'));
  undoBtn.innerHTML = PF.icon('undo'); redoBtn.innerHTML = PF.icon('redo');
  undoBtn.onclick = () => PF.history.undo(); redoBtn.onclick = () => PF.history.redo();
  PF.bus.on('history', () => { undoBtn.disabled = !PF.history.canUndo(); redoBtn.disabled = !PF.history.canRedo(); });

  const toggles = [
    ['#btn-grid', 'grid', 'grid', 'Toggle grid', k("mod+'")],
    ['#btn-rulers', 'ruler', 'rulers', 'Toggle rulers & guides', k('mod+shift+R')],
    ['#btn-snap', 'magnet', 'snapObjects', 'Snap to objects & guides', ''],
  ];
  toggles.forEach(([sel, icon, pref, label, key]) => {
    const b = $(sel); b.innerHTML = PF.icon(icon); ui.tip(b, label, key);
    b.onclick = () => PF.setPref(pref, !PF.prefs[pref]);
  });
  function syncToggles() { toggles.forEach(([sel, , pref]) => { $(sel).classList.toggle('active', !!PF.prefs[pref]); $(sel).setAttribute('aria-pressed', String(!!PF.prefs[pref])); }); $('#workspace').classList.toggle('no-rulers', !PF.prefs.rulers); PF.stage && PF.bus.emit('view'); }
  PF.bus.on('prefs', syncToggles); syncToggles();

  const saveBtn = $('#btn-save'); saveBtn.innerHTML = PF.icon('save', 16) + '<span>Save</span>'; ui.tip(saveBtn, 'Save project', k('mod+S'));
  saveBtn.onclick = () => PF.projects.saveNow(true);
  const exportBtn = $('#btn-export'); exportBtn.innerHTML = PF.icon('download', 16) + '<span>Export</span>'; ui.tip(exportBtn, 'Export design', k('mod+E'));
  exportBtn.onclick = () => PF.showExport();
  const homeBtn = $('#btn-home'); ui.tip(homeBtn, 'Projects & templates', k('mod+O'));
  homeBtn.onclick = () => PF.showHome();
  $('#btn-help').innerHTML = PF.icon('help'); ui.tip($('#btn-help'), 'Help & shortcuts', '?');
  $('#btn-help').onclick = (e) => ui.menu(menuDefs().Help, e.currentTarget);

  /* ----- menus ----- */
  function menuDefs() {
    const has = S.doc && PF.sel.els().length > 0, els = PF.sel.els(), P = PF.prefs;
    const view = PF.view;
    return {
      File: [
        { label: 'New design…', icon: 'plus', key: '', action: () => PF.showHome('create') },
        { label: 'Projects & templates…', icon: 'folder', key: k('mod+O'), action: () => PF.showHome() },
        { divider: true },
        { label: 'Save', icon: 'save', key: k('mod+S'), action: () => PF.projects.saveNow(true) },
        { label: 'Rename project…', action: () => PF.projects.renameCurrent() },
        { label: 'Duplicate project', icon: 'copy', action: () => PF.projects.duplicateCurrent() },
        { divider: true },
        { label: 'Import image…', icon: 'image', key: 'I', action: () => PF.pickImage() },
        { label: 'Open project file…', icon: 'upload', action: () => PF.projects.importFilePicker() },
        { label: 'Save project file (.pixelforge)', icon: 'download', action: () => PF.projects.exportFile() },
        { label: 'Export image…', icon: 'download', key: k('mod+E'), action: () => PF.showExport() },
        { divider: true },
        { label: 'Delete project…', icon: 'trash', danger: true, action: () => PF.projects.deleteCurrent() },
      ],
      Edit: [
        { label: 'Undo', icon: 'undo', key: k('mod+Z'), disabled: !PF.history.canUndo(), action: () => PF.history.undo() },
        { label: 'Redo', icon: 'redo', key: k('mod+shift+Z'), disabled: !PF.history.canRedo(), action: () => PF.history.redo() },
        { divider: true },
        { label: 'Cut', icon: 'scissors', key: k('mod+X'), disabled: !has, action: ops.cut },
        { label: 'Copy', icon: 'copy', key: k('mod+C'), disabled: !has, action: ops.copy },
        { label: 'Paste', key: k('mod+V'), action: ops.paste },
        { label: 'Duplicate', key: k('mod+D'), disabled: !has, action: () => ops.duplicate() },
        { label: 'Delete', icon: 'trash', key: 'Del', disabled: !has, action: ops.remove },
        { label: 'Select all', key: k('mod+A'), action: ops.selectAll },
        { divider: true },
        { label: 'Group', icon: 'group', key: k('mod+G'), disabled: els.length < 2, action: ops.group },
        { label: 'Ungroup', icon: 'ungroup', key: k('mod+shift+G'), disabled: !els.some((e) => e.type === 'group'), action: ops.ungroup },
        { label: 'Lock / unlock', icon: 'lock', key: k('mod+shift+L'), disabled: !has, action: ops.toggleLock },
        { label: 'Save to asset library', icon: 'star', disabled: !has, action: ops.saveToLibrary },
      ],
      View: [
        { label: 'Zoom in', icon: 'plus', key: k('mod++'), action: () => view.zoomBy(1.25) },
        { label: 'Zoom out', icon: 'minus', key: k('mod+-'), action: () => view.zoomBy(0.8) },
        { label: 'Fit to screen', icon: 'fit', key: k('mod+0'), action: () => view.fit() },
        { label: 'Actual size (100%)', key: k('mod+1'), action: () => view.actual() },
        { label: 'Zoom to selection', key: k('mod+2'), action: () => view.fitSelection() },
        { divider: true },
        { label: 'Show grid', checked: P.grid, key: k("mod+'"), action: () => PF.setPref('grid', !P.grid) },
        { label: 'Snap to grid', checked: P.snapGrid, action: () => PF.setPref('snapGrid', !P.snapGrid) },
        { label: 'Snap to objects & guides', checked: P.snapObjects, action: () => PF.setPref('snapObjects', !P.snapObjects) },
        { label: 'Show rulers', checked: P.rulers, key: k('mod+shift+R'), action: () => PF.setPref('rulers', !P.rulers) },
        { label: 'Show guides', checked: P.guides, action: () => PF.setPref('guides', !P.guides) },
        { label: 'Clear all guides', disabled: !(S.doc && S.doc.guides.length), action: () => { S.doc.guides = []; PF.changed(); PF.commit(); } },
      ],
      Help: [
        { label: 'Keyboard shortcuts', icon: 'keyboard', key: '?', action: ui.showShortcuts },
        { label: 'Replay the quick tour', icon: 'sparkle', action: () => PF.startTour && PF.startTour() },
        { label: 'About Pixel Forge', action: () => ui.modal({ title: 'About Pixel Forge', body: h('div', { class: 'about' }, h('p', null, 'Pixel Forge is a browser-based design studio. Everything you make is stored in this browser — no account, no server.'), h('p', { class: 'muted' }, 'Projects live in IndexedDB; use File → Save project file to keep a portable backup.')), buttons: [{ label: 'Close', primary: true }] }) },
      ],
    };
  }
  ['File', 'Edit', 'View'].forEach((n) => {
    const b = h('button', { class: 'menubtn', dataset: { menu: n }, onclick: (e) => ui.menu(menuDefs()[n], e.currentTarget) }, n);
    $('#menubar').appendChild(b);
  });
  const mm = $('#btn-menu-mobile'); mm.innerHTML = PF.icon('menu'); ui.tip(mm, 'Menu');
  mm.dataset.menu = 'all';
  mm.onclick = (e) => { const d = menuDefs(); ui.menu([{ header: 'File' }].concat(d.File, [{ header: 'Edit' }], d.Edit, [{ header: 'View' }], d.View, [{ header: 'Help' }], d.Help), e.currentTarget); };

  /* ======================= left panel tabs ======================= */
  const tabs = [['layers', 'Layers', 'layers'], ['elements', 'Elements', 'shapes'], ['assets', 'Assets', 'folder']];
  const tabBar = $('#left-tabs');
  tabs.forEach(([id, label, icon]) => {
    const b = h('button', { class: 'ltab', dataset: { tab: id }, role: 'tab', onclick: () => setTab(id), html: PF.icon(icon, 16) + '<span>' + label + '</span>' });
    tabBar.appendChild(b);
  });
  function setTab(id) {
    PF.$$('.ltab', tabBar).forEach((b) => { b.classList.toggle('active', b.dataset.tab === id); b.setAttribute('aria-selected', String(b.dataset.tab === id)); });
    PF.$$('.lpane').forEach((p) => p.classList.toggle('on', p.id === 'pane-' + id));
    if (id === 'assets') { renderAssets(); }
  }
  PF.setLeftTab = setTab;

  /* ======================= layers ======================= */
  const layersEl = $('#layers-list');
  const rowRefs = new Map();
  function layerThumb(el) {
    const box = h('span', { class: 'lthumb' });
    if (el.type === 'image') {
      const a = PF.assets.get(el.assetId);
      if (a) box.appendChild(h('img', { src: a.dataURL, alt: '' })); else box.innerHTML = PF.icon('image', 16);
    } else if (el.type === 'text') {
      box.appendChild(h('b', { style: { color: el.fill.type === 'none' ? '#999' : el.fill.color, fontFamily: PF.fonts.stack(el.family) } }, 'Aa'));
    } else if (el.type === 'group') box.innerHTML = PF.icon('group', 16);
    else {
      const w = 22, hh = el.type === 'line' ? 0 : 22;
      const d = PF.shapePath(Object.assign({}, el, { w, h: hh, radius: Math.min((el.radius || 0) * 22 / Math.max(el.w, 1), 11) }));
      const fill = el.type === 'line' || el.fill.type === 'none' ? 'none' : el.fill.color;
      const stroke = el.type === 'line' || el.stroke.on || el.fill.type === 'none' ? (el.stroke.color || '#999') : 'none';
      box.innerHTML = '<svg width="24" height="24" viewBox="-1 -1 24 24"><path d="' + d + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + (el.type === 'line' ? 2.5 : 1.5) + '" transform="translate(0,' + (el.type === 'line' ? 11 - 0 : 0) + ')" ' + (el.type === 'line' ? 'transform="translate(0,0)"' : '') + '/></svg>';
    }
    return box;
  }
  function startRename(row, el) {
    const nm = $('.lname', row);
    const inp = h('input', { class: 'lrename', value: PF.elName(el), maxlength: 60 });
    nm.replaceWith(inp); inp.focus(); inp.select();
    const done = (save) => {
      if (!inp.parentNode) return;
      if (save && inp.value.trim()) { el.name = inp.value.trim(); if (el.type === 'text') el.nameAuto = false; PF.commit(); }
      PF.bus.emit('layers');
    };
    inp.addEventListener('blur', () => done(true));
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = ''; done(false); } });
  }
  function dragState() { return layersEl.__drag; }
  function renderLayers() {
    layersEl.innerHTML = ''; rowRefs.clear();
    const arr = S.doc ? S.doc.elements : [];
    $('#layer-count').textContent = arr.length ? arr.length + (arr.length === 1 ? ' layer' : ' layers') : '';
    if (!arr.length) {
      layersEl.appendChild(h('div', { class: 'empty' },
        h('div', { class: 'empty-ic', html: PF.icon('layers', 28) }),
        h('strong', null, 'No layers yet'),
        h('p', null, 'Everything you add to the canvas appears here. Start with some text, a shape or an image.'),
        h('div', { class: 'empty-actions' },
          h('button', { class: 'btn small', onclick: () => ops.insertText('heading') }, 'Add text'),
          h('button', { class: 'btn small', onclick: () => setTab('elements') }, 'Browse shapes'),
          h('button', { class: 'btn small', onclick: () => PF.pickImage() }, 'Add image'))));
      updateLayerButtons();
      return;
    }
    for (let i = arr.length - 1; i >= 0; i--) {
      const el = arr[i];
      const eye = h('button', { class: 'lbtn', 'aria-label': el.visible ? 'Hide layer' : 'Show layer', html: PF.icon(el.visible ? 'eye' : 'eyeOff', 15), onclick: (e) => { e.stopPropagation(); el.visible = !el.visible; PF.structure(); PF.commit(); } });
      const lock = h('button', { class: 'lbtn' + (el.locked ? ' on' : ''), 'aria-label': el.locked ? 'Unlock layer' : 'Lock layer', html: PF.icon(el.locked ? 'lock' : 'unlock', 15), onclick: (e) => { e.stopPropagation(); el.locked = !el.locked; PF.structure(); PF.commit(); } });
      const dup = h('button', { class: 'lbtn hov', 'aria-label': 'Duplicate layer', html: PF.icon('copy', 15), onclick: (e) => { e.stopPropagation(); PF.sel.set([el.id]); ops.duplicate(); } });
      const del = h('button', { class: 'lbtn hov', 'aria-label': 'Delete layer', html: PF.icon('trash', 15), onclick: (e) => { e.stopPropagation(); PF.sel.set([el.id]); ops.remove(); } });
      ui.tip(eye, el.visible ? 'Hide' : 'Show'); ui.tip(lock, el.locked ? 'Unlock' : 'Lock'); ui.tip(dup, 'Duplicate'); ui.tip(del, 'Delete');
      const row = h('div', { class: 'layer' + (PF.sel.has(el.id) ? ' sel' : '') + (el.locked ? ' locked' : '') + (el.visible ? '' : ' off'), draggable: true, dataset: { id: el.id }, tabindex: 0, role: 'option' },
        layerThumb(el),
        h('span', { class: 'lname', title: 'Double-click to rename' }, PF.elName(el)),
        el.type === 'group' ? h('span', { class: 'lbadge' }, String(el.children.length)) : null,
        h('span', { class: 'lactions' }, dup, del), lock, eye);
      row.addEventListener('click', (e) => {
        if (e.shiftKey || e.ctrlKey || e.metaKey) PF.sel.toggle(el.id); else PF.sel.set([el.id]);
      });
      row.addEventListener('dblclick', (e) => { if (e.target.closest('.lbtn')) return; startRename(row, el); });
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') { PF.sel.set([el.id]); } if (e.key === 'F2') startRename(row, el); });
      row.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!PF.sel.has(el.id)) PF.sel.set([el.id]); ui.canvasMenu(e.clientX, e.clientY); });
      row.addEventListener('dragstart', (e) => { layersEl.__drag = el.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', el.id); row.classList.add('dragging'); });
      row.addEventListener('dragend', () => { layersEl.__drag = null; row.classList.remove('dragging'); PF.$$('.drop-above,.drop-below', layersEl).forEach((r) => r.classList.remove('drop-above', 'drop-below')); });
      row.addEventListener('dragover', (e) => {
        if (!dragState() || dragState() === el.id) return;
        e.preventDefault();
        const r = row.getBoundingClientRect(), upper = e.clientY < r.top + r.height / 2;
        row.classList.toggle('drop-above', upper); row.classList.toggle('drop-below', !upper);
      });
      row.addEventListener('dragleave', () => row.classList.remove('drop-above', 'drop-below'));
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const r = row.getBoundingClientRect(), upper = e.clientY < r.top + r.height / 2, id = dragState();
        row.classList.remove('drop-above', 'drop-below');
        if (id) ops.moveLayer(id, el.id, upper); // panel is top-first, so "upper half" = above = later in array
      });
      rowRefs.set(el.id, row);
      layersEl.appendChild(row);
    }
    updateLayerButtons();
  }
  function syncLayerSelection() {
    rowRefs.forEach((row, id) => row.classList.toggle('sel', PF.sel.has(id)));
    const first = S.selection[0] && rowRefs.get(S.selection[0]);
    if (first && first.scrollIntoView && S.selection.length === 1) { const r = first.getBoundingClientRect(), p = layersEl.getBoundingClientRect(); if (r.top < p.top || r.bottom > p.bottom) first.scrollIntoView({ block: 'nearest' }); }
    updateLayerButtons();
  }
  const lbtns = {};
  [['group', 'group', 'Group', k('mod+G'), () => ops.group()], ['ungroup', 'ungroup', 'Ungroup', k('mod+shift+G'), () => ops.ungroup()], ['dup', 'copy', 'Duplicate', k('mod+D'), () => ops.duplicate()], ['front', 'front', 'Bring to front', '', () => ops.order('front')], ['back', 'back', 'Send to back', '', () => ops.order('back')], ['del', 'trash', 'Delete', 'Del', () => ops.remove()]].forEach(([id, icon, label, key, fn]) => {
    const b = h('button', { class: 'icon-btn', html: PF.icon(icon, 16), onclick: fn }); ui.tip(b, label, key); lbtns[id] = b; $('#layer-tools').appendChild(b);
  });
  function updateLayerButtons() {
    const els = PF.sel.els();
    lbtns.group.disabled = els.length < 2; lbtns.ungroup.disabled = !els.some((e) => e.type === 'group');
    ['dup', 'front', 'back', 'del'].forEach((i) => { lbtns[i].disabled = !els.length; });
  }
  PF.bus.on('layers', renderLayers); PF.bus.on('doc', renderLayers); PF.bus.on('selection', syncLayerSelection);
  PF.bus.on('assets', () => { if (S.doc) renderLayers(); });

  /* ======================= elements pane ======================= */
  const elPane = $('#pane-elements');
  function section(title, ...kids) { return h('section', { class: 'psec' }, h('h3', null, title), ...kids); }
  const shapeDefs = [['rect', 'Rectangle', 'rect'], ['rounded', 'Rounded', 'rect'], ['ellipse', 'Circle', 'ellipse'], ['triangle', 'Triangle', 'polygon'], ['diamond', 'Diamond', 'polygon'], ['pentagon', 'Pentagon', 'polygon'], ['hexagon', 'Hexagon', 'polygon'], ['star', 'Star', 'star'], ['burst', 'Burst', 'star'], ['arrow', 'Arrow', 'arrow'], ['heart', 'Heart', 'heart'], ['line', 'Line', 'line']];
  function shapeSvg(kind) {
    const m = { rect: { type: 'rect', w: 30, h: 22 }, rounded: { type: 'rect', w: 30, h: 22, radius: 8 }, ellipse: { type: 'ellipse', w: 26, h: 26 }, triangle: { type: 'polygon', sides: 3, w: 28, h: 25 }, diamond: { type: 'polygon', sides: 4, w: 27, h: 27 }, pentagon: { type: 'polygon', sides: 5, w: 27, h: 26 }, hexagon: { type: 'polygon', sides: 6, w: 29, h: 26 }, star: { type: 'star', points: 5, inner: 0.45, w: 28, h: 27 }, burst: { type: 'star', points: 14, inner: 0.8, w: 28, h: 28 }, arrow: { type: 'arrow', w: 30, h: 20 }, heart: { type: 'heart', w: 28, h: 25 }, line: { type: 'line', w: 30, h: 0 } }[kind];
    const d = PF.shapePath(m);
    return '<svg width="38" height="34" viewBox="-4 -4 38 34" fill="' + (kind === 'line' ? 'none' : 'currentColor') + '" stroke="' + (kind === 'line' ? 'currentColor' : 'none') + '" stroke-width="3" stroke-linecap="round"><path d="' + d + '"' + (kind === 'line' ? ' transform="translate(0,13)"' : '') + '/></svg>';
  }
  const quickBgs = [['#ffffff', null], ['#16171a', null], ['#c6ff3d', null], ['#ff5d73', '#ffb36b'], ['#4cc9f0', '#7b2ff7'], ['#0f2027', '#2c5364'], ['#f6d365', '#fda085'], ['#a1c4fd', '#c2e9fb'], ['#232526', '#414345'], ['#ee9ca7', '#ffdde1']];
  elPane.appendChild(section('Text',
    h('button', { class: 'text-preset', style: { fontWeight: 800, fontSize: '21px' }, onclick: () => ops.insertText('heading') }, 'Add a heading'),
    h('button', { class: 'text-preset', style: { fontWeight: 600, fontSize: '16px' }, onclick: () => ops.insertText('sub') }, 'Add a subheading'),
    h('button', { class: 'text-preset', style: { fontWeight: 400, fontSize: '13px' }, onclick: () => ops.insertText('body') }, 'Add a little bit of body text')));
  elPane.appendChild(section('Shapes', h('div', { class: 'shape-grid' }, shapeDefs.map((s) => { const b = h('button', { class: 'shape-btn', html: shapeSvg(s[0]), onclick: () => ops.insertShape(s[0]) }); ui.tip(b, s[1], '', 'top'); return b; }))));
  elPane.appendChild(section('Images',
    h('button', { class: 'drop-btn', onclick: () => PF.pickImage(), html: PF.icon('upload', 20) + '<span><b>Upload images</b><small>or drag files onto the canvas, or paste</small></span>' })));
  elPane.appendChild(section('Backgrounds', h('div', { class: 'bg-grid' }, quickBgs.map((c) => {
    const b = h('button', { class: 'bg-chip', style: { background: c[1] ? 'linear-gradient(135deg,' + c[0] + ',' + c[1] + ')' : c[0] }, onclick: () => {
      const bg = S.doc.bg; bg.type = c[1] ? 'linear' : 'solid'; bg.color = c[0]; if (c[1]) { bg.color2 = c[1]; bg.angle = 135; }
      PF.changed(); PF.bus.emit('inspector-rebuild'); PF.commit();
    } });
    ui.tip(b, c[1] ? 'Gradient background' : 'Solid background', '', 'top');
    return b;
  }))));

  /* ======================= assets pane ======================= */
  const assetPane = $('#pane-assets');
  const PRESETS = [['Forge', ['#c6ff3d', '#16171a', '#f2f3f5', '#7a7d88', '#ff5d73']], ['Sunset', ['#2d1b4e', '#c9184a', '#ff758f', '#ffb347', '#ffe8d6']], ['Ocean', ['#03045e', '#0077b6', '#00b4d8', '#90e0ef', '#caf0f8']], ['Earth', ['#283618', '#606c38', '#fefae0', '#dda15e', '#bc6c25']], ['Candy', ['#ff006e', '#fb5607', '#ffbe0b', '#8338ec', '#3a86ff']], ['Mono', ['#0b0b0b', '#3a3a3a', '#8a8a8a', '#d6d6d6', '#ffffff']]];
  function swatch(hex, extra) {
    const b = h('button', { class: 'swatch', style: { background: hex }, 'aria-label': 'Use colour ' + hex, onclick: () => PF.applyColor(hex) });
    ui.tip(b, hex.toUpperCase(), '', 'top');
    if (extra) b.appendChild(extra);
    return b;
  }
  let assetsRender = 0;
  async function renderAssets() {
    const token = ++assetsRender;
    const [imgs, lib] = await Promise.all([PF.assets.list(), PF.db.all('library')]);
    if (token !== assetsRender) return;
    assetPane.innerHTML = '';
    // images
    assetPane.appendChild(section('My images',
      imgs.length ? h('div', { class: 'asset-grid' }, imgs.map((a) => {
        const t = h('div', { class: 'asset', draggable: true, title: a.name, onclick: () => { PF.assets.ensure(a.id).then((x) => { if (x) ops.insertImage(x); }); } },
          h('img', { src: a.dataURL, alt: a.name, draggable: false }),
          h('button', { class: 'asset-del', 'aria-label': 'Delete image', html: PF.icon('close', 12), onclick: async (e) => { e.stopPropagation(); if (await ui.confirm({ title: 'Delete image?', message: '“' + a.name + '” will be removed from your library. Designs that use it will show a placeholder.', confirmText: 'Delete', danger: true })) PF.assets.remove(a.id); } }));
        t.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-pf-asset', a.id); e.dataTransfer.effectAllowed = 'copy'; });
        return t;
      })) : h('div', { class: 'empty small' }, h('p', null, 'Images you import are kept here so you can reuse them in any design.'), h('button', { class: 'btn small', onclick: () => PF.pickImage() }, 'Upload an image'))));
    // library
    assetPane.appendChild(section('Saved elements',
      lib.length ? h('div', { class: 'asset-grid' }, lib.sort((a, b) => b.createdAt - a.createdAt).map((l) => h('div', { class: 'asset lib', title: l.name, onclick: () => ops.insertFromLibrary(l) },
        h('img', { src: l.thumb, alt: l.name }),
        h('button', { class: 'asset-del', 'aria-label': 'Remove from library', html: PF.icon('close', 12), onclick: async (e) => { e.stopPropagation(); await PF.db.del('library', l.id); renderAssets(); } })))) :
        h('div', { class: 'empty small' }, h('p', null, 'Select layers on the canvas and choose “Save to asset library” to reuse them later.'))));
    // my colours
    const doc = S.doc;
    const addInput = h('input', { type: 'color', class: 'hidden-color', value: '#c6ff3d' });
    addInput.addEventListener('change', () => { if (doc && doc.palette.indexOf(addInput.value) < 0) { doc.palette.push(addInput.value); PF.commit(); renderAssets(); } });
    const addBtn = h('button', { class: 'swatch add', 'aria-label': 'Add colour to project palette', html: PF.icon('plus', 14), onclick: () => addInput.click() }); ui.tip(addBtn, 'Add colour', '', 'top');
    assetPane.appendChild(section('Project colours',
      h('div', { class: 'swatches' }, (doc ? doc.palette : []).map((c, i) => swatch(c, h('span', { class: 'sw-x', role: 'button', 'aria-label': 'Remove colour', html: '×', onclick: (e) => { e.stopPropagation(); doc.palette.splice(i, 1); PF.commit(); renderAssets(); } }))), addBtn, addInput),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn small', onclick: async () => { const n = await ui.prompt({ title: 'Save palette', label: 'Palette name', value: 'My palette' }); if (n) { PF.setPref('palettes', PF.prefs.palettes.concat([{ name: n, colors: doc.palette.slice() }])); renderAssets(); PF.toast('Palette saved', 'success'); } } }, 'Save as palette'))));
    if (PF.prefs.recentColors.length) assetPane.appendChild(section('Recent colours', h('div', { class: 'swatches' }, PF.prefs.recentColors.map((c) => swatch(c)))));
    // palettes
    const saved = PF.prefs.palettes.map((p, i) => ({ name: p.name, colors: p.colors, idx: i }));
    assetPane.appendChild(section('Palettes', saved.concat(PRESETS.map((p) => ({ name: p[0], colors: p[1], preset: 1 }))).map((p) =>
      h('div', { class: 'palette' }, h('div', { class: 'palette-head' }, h('span', null, p.name), p.preset ? null : h('button', { class: 'icon-btn tiny', 'aria-label': 'Delete palette', html: PF.icon('trash', 13), onclick: () => { PF.setPref('palettes', PF.prefs.palettes.filter((_, i) => i !== p.idx)); renderAssets(); } }), h('button', { class: 'link-btn', onclick: () => { p.colors.forEach((c) => { if (doc.palette.indexOf(c) < 0) doc.palette.push(c); }); PF.commit(); renderAssets(); PF.toast('Colours added to this project', 'success'); } }, 'Add to project')),
        h('div', { class: 'swatches' }, p.colors.map((c) => swatch(c)))))));
  }
  ['assets', 'library', 'doc', 'prefs'].forEach((ev) => PF.bus.on(ev, (arg) => { if (ev === 'prefs' && arg !== 'recentColors' && arg !== 'palettes') return; if ($('#pane-assets').classList.contains('on')) renderAssets(); }));

  /* ======================= floating context bar ======================= */
  const ctxbar = $('#ctxbar');
  function ctxBtn(icon, label, fn, key) { const b = h('button', { class: 'icon-btn', html: PF.icon(icon, 16), onclick: fn }); ui.tip(b, label, key, 'top'); return b; }
  function buildCtx(els) {
    ctxbar.innerHTML = '';
    const one = els.length === 1 ? els[0] : null;
    if (S.cropId) { ctxbar.appendChild(h('button', { class: 'btn small primary', onclick: () => PF.stage.exitCrop() }, 'Done cropping')); return; }
    if (one && one.type === 'text') ctxbar.appendChild(ctxBtn('text', 'Edit text', () => PF.stage.startTextEdit(one, false), 'Enter'));
    if (one && one.type === 'image') ctxbar.appendChild(ctxBtn('crop', 'Crop', () => PF.stage.enterCrop(one), 'C'));
    ctxbar.appendChild(ctxBtn('copy', 'Duplicate', () => ops.duplicate(), k('mod+D')));
    if (els.length > 1) ctxbar.appendChild(ctxBtn('group', 'Group', () => ops.group(), k('mod+G')));
    if (one && one.type === 'group') ctxbar.appendChild(ctxBtn('ungroup', 'Ungroup', () => ops.ungroup(), k('mod+shift+G')));
    ctxbar.appendChild(ctxBtn(els.every((e) => e.locked) ? 'lock' : 'unlock', els.every((e) => e.locked) ? 'Unlock' : 'Lock', () => ops.toggleLock(), k('mod+shift+L')));
    ctxbar.appendChild(ctxBtn('front', 'Bring to front', () => ops.order('front')));
    ctxbar.appendChild(ctxBtn('trash', 'Delete', () => ops.remove(), 'Del'));
  }
  let ctxKey = '';
  const updateCtx = PF.raf(() => {
    const els = PF.sel.els(), r = PF.stage.selectionScreenRect();
    const hide = !els.length || !r || S.tool !== 'select' || S.editingId || PF.stage.isBusy() || (S.doc && !S.doc.elements.length);
    if (hide) { ctxbar.classList.remove('on'); return; }
    const key = els.map((e) => e.id + e.locked + e.type).join() + S.cropId;
    if (key !== ctxKey) { ctxKey = key; buildCtx(els); }
    ctxbar.classList.add('on');
    const st = $('#stage').getBoundingClientRect(), cw = ctxbar.offsetWidth, ch = ctxbar.offsetHeight;
    let x = r.x + r.w / 2 - cw / 2, y = r.y - ch - 48;
    if (y < 8) y = Math.min(r.y + r.h + 48, st.height - ch - 56);
    ctxbar.style.left = PF.clamp(x, 8, st.width - cw - 8) + 'px'; ctxbar.style.top = PF.clamp(y, 8, st.height - ch - 8) + 'px';
    ctxbar.classList.add('on');
  });
  ['render', 'selection', 'view', 'layers'].forEach((ev) => PF.bus.on(ev, updateCtx));
  window.addEventListener('pointerup', () => setTimeout(updateCtx, 0));

  /* ======================= zoom bar ======================= */
  const zb = $('#zoombar');
  const zlabel = h('button', { class: 'zlabel', 'aria-label': 'Zoom level', onclick: (e) => ui.menu([25, 50, 75, 100, 150, 200, 400].map((z) => ({ label: z + '%', action: () => PF.view.setZoom(z / 100) })).concat([{ divider: true }, { label: 'Fit to screen', icon: 'fit', action: () => PF.view.fit() }, { label: 'Zoom to selection', action: () => PF.view.fitSelection() }]), Object.assign(e.currentTarget, { dataset: { menu: 'z', menuUp: '1' } })) }, '100%');
  const zout = h('button', { class: 'icon-btn', html: PF.icon('minus', 16), onclick: () => PF.view.zoomBy(0.8) }); ui.tip(zout, 'Zoom out', k('mod+-'), 'top');
  const zin = h('button', { class: 'icon-btn', html: PF.icon('plus', 16), onclick: () => PF.view.zoomBy(1.25) }); ui.tip(zin, 'Zoom in', k('mod++'), 'top');
  const zfit = h('button', { class: 'icon-btn', html: PF.icon('fit', 16), onclick: () => PF.view.fit() }); ui.tip(zfit, 'Fit to screen', k('mod+0'), 'top');
  zb.append(zout, zlabel, zin, zfit);
  PF.bus.on('view', () => { zlabel.textContent = Math.round(PF.view.zoom * 100) + '%'; });

  /* ======================= mobile drawers ======================= */
  const app = $('#app');
  function drawer(which) {
    const cls = which === 'left' ? 'show-left' : 'show-right';
    const other = which === 'left' ? 'show-right' : 'show-left';
    app.classList.remove(other); app.classList.toggle(cls);
  }
  $('#mb-left').innerHTML = PF.icon('layers', 20) + '<span>Layers</span>';
  $('#mb-tools').innerHTML = PF.icon('plus', 20) + '<span>Add</span>';
  $('#mb-right').innerHTML = PF.icon('palette', 20) + '<span>Design</span>';
  $('#mb-left').onclick = () => { setTab('layers'); drawer('left'); };
  $('#mb-tools').onclick = () => { setTab('elements'); app.classList.remove('show-right'); app.classList.add('show-left'); };
  $('#mb-right').onclick = () => drawer('right');
  $('#scrim').onclick = () => app.classList.remove('show-left', 'show-right');
  PF.bus.on('doc', () => app.classList.remove('show-left', 'show-right'));

  setTab('layers');
  PF.bus.emit('history');
})();
