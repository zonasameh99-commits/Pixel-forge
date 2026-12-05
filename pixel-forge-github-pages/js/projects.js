/* PIXEL FORGE — projects.js : local project system (IndexedDB), autosave, project files, home screen */
(function () {
  'use strict';
  const PF = window.PF, h = PF.h, S = PF.state, ui = PF.ui, $ = PF.$;
  const P = (PF.projects = {});

  /* ---------- serialisation ---------- */
  const strip = (k, v) => (k[0] === '_' ? undefined : v);
  function toRecord(doc, thumb) {
    const rec = JSON.parse(JSON.stringify({ id: doc.id, name: doc.name, width: doc.width, height: doc.height, bg: doc.bg, elements: doc.elements, guides: doc.guides, palette: doc.palette, createdAt: doc.createdAt, updatedAt: doc.updatedAt }, strip));
    if (thumb) rec.thumb = thumb;
    return rec;
  }
  function makeThumb(doc) {
    try { return PF.render.thumbnail(doc, 420, 340).toDataURL('image/jpeg', 0.82); } catch (e) { return null; }
  }
  P.list = async function () { const all = await PF.db.all('projects'); return all.sort((a, b) => b.updatedAt - a.updatedAt); };

  /* ---------- save / autosave ---------- */
  let saving = null;
  P.saveNow = async function (manual) {
    const doc = S.doc;
    if (!doc) return;
    if (S.editingId && PF.stage) PF.stage.endTextEdit();
    S.saveStatus = 'saving'; PF.bus.emit('save-status');
    try {
      await PF.assets.preload(doc);
      const rec = toRecord(doc, makeThumb(doc));
      await PF.db.put('projects', rec);
      PF.setPref('lastProject', doc.id);
      if (S.doc === doc) { S.saveStatus = S.saveStatus === 'dirty' ? 'dirty' : 'saved'; if (S.saveStatus !== 'dirty') S.saveStatus = 'saved'; }
      PF.bus.emit('save-status');
      if (manual) PF.toast(PF.db.mode === 'idb' ? 'Project saved' : 'Saved for this session (browser storage unavailable)', PF.db.mode === 'idb' ? 'success' : 'info');
    } catch (e) {
      console.error(e); S.saveStatus = 'error'; PF.bus.emit('save-status');
      PF.toast('Could not save: ' + (e && e.message ? e.message : 'storage error') + '. Try “Save project file” to keep a backup.', 'error');
    }
  };
  const autosave = PF.debounce(() => { if (S.doc && S.saveStatus === 'dirty') P.saveNow(false); }, 1400);
  PF.bus.on('autosave', autosave);
  PF.commitMeta = function () { S.doc.updatedAt = Date.now(); S.saveStatus = 'dirty'; PF.bus.emit('save-status'); PF.bus.emit('autosave'); PF.bus.emit('meta'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.doc && S.saveStatus === 'dirty') { autosave.cancel(); P.saveNow(false); } });
  window.addEventListener('pagehide', () => { if (S.doc && S.saveStatus === 'dirty') { autosave.cancel(); P.saveNow(false); } });
  window.addEventListener('beforeunload', (e) => { if (S.doc && S.saveStatus === 'dirty' && PF.db.mode !== 'idb') { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- open / create ---------- */
  P.openDoc = async function (doc) {
    if (S.doc && S.saveStatus === 'dirty') { autosave.cancel(); await P.saveNow(false); }
    doc = PF.newDoc(doc);
    await PF.assets.preload(doc);
    PF.loadDoc(doc);
    PF.setPref('lastProject', doc.id);
    hideHome();
    return doc;
  };
  P.open = async function (id, o) {
    const rec = await PF.db.get('projects', id).catch(() => null);
    if (!rec) { if (!(o && o.quiet)) PF.toast('That project could not be found.', 'error'); return false; }
    await P.openDoc(rec);
    return true;
  };
  P.create = async function (o) {
    const doc = PF.newDoc({ name: o.name, width: o.width, height: o.height, bg: { type: 'solid', color: o.bg || '#ffffff', color2: '#c6ff3d', angle: 135, assetId: null, fit: 'cover' } });
    await P.openDoc(doc);
    await P.saveNow(false);
    PF.view.fit();
    PF.toast('New design ready — ' + doc.width + ' × ' + doc.height, 'success');
  };
  P.createFromTemplate = async function (t) {
    const doc = PF.templates.makeDoc(t);
    await P.openDoc(doc);
    await P.saveNow(false);
    PF.view.fit();
    PF.toast('“' + t.name + '” opened — everything is editable', 'success');
  };

  /* ---------- rename / duplicate / delete ---------- */
  P.rename = async function (id) {
    const rec = id === (S.doc && S.doc.id) ? S.doc : await PF.db.get('projects', id);
    if (!rec) return;
    const n = await ui.prompt({ title: 'Rename project', label: 'Project name', value: rec.name });
    if (!n) return;
    if (S.doc && S.doc.id === id) { S.doc.name = n; PF.commitMeta(); await P.saveNow(false); }
    else { rec.name = n; rec.updatedAt = Date.now(); await PF.db.put('projects', rec); }
    refreshHome();
  };
  P.renameCurrent = () => S.doc && P.rename(S.doc.id);
  P.duplicate = async function (id) {
    if (S.doc && S.doc.id === id) await P.saveNow(false);
    const rec = await PF.db.get('projects', id);
    if (!rec) return;
    const c = PF.clone(rec); c.id = PF.uid('p'); c.name = rec.name + ' copy'; c.createdAt = c.updatedAt = Date.now();
    PF.walk(c.elements, (e) => { e.id = PF.uid('e'); });
    await PF.db.put('projects', c);
    PF.toast('Duplicated as “' + c.name + '”', 'success');
    refreshHome();
  };
  P.duplicateCurrent = () => S.doc && P.duplicate(S.doc.id);
  P.remove = async function (id) {
    const rec = await PF.db.get('projects', id);
    if (!rec) return;
    if (!(await ui.confirm({ title: 'Delete project?', message: '“' + rec.name + '” will be permanently removed from this browser. Save a project file first if you may need it again.', confirmText: 'Delete project', danger: true }))) return;
    await PF.db.del('projects', id);
    if (PF.prefs.lastProject === id) PF.setPref('lastProject', null);
    if (S.doc && S.doc.id === id) { S.doc = null; PF.bus.emit('doc-closed'); showHome(); }
    PF.toast('Project deleted', 'info');
    refreshHome();
  };
  P.deleteCurrent = () => S.doc && P.remove(S.doc.id);

  /* ---------- project files ---------- */
  P.exportFile = async function (id) {
    let rec;
    if (!id || (S.doc && S.doc.id === id)) { if (!S.doc) return; rec = toRecord(S.doc); }
    else rec = await PF.db.get('projects', id);
    if (!rec) return;
    delete rec.thumb;
    const assets = await PF.assets.bundle(rec);
    const blob = new Blob([JSON.stringify({ format: 'pixelforge', version: 1, app: 'Pixel Forge', savedAt: new Date().toISOString(), project: rec, assets })], { type: 'application/json' });
    PF.download(blob, PF.slug(rec.name) + '.pixelforge');
    PF.toast('Project file downloaded', 'success');
  };
  P.importFile = async function (file) {
    try {
      const data = JSON.parse(await PF.readText(file));
      if (!data || data.format !== 'pixelforge' || !data.project || !Array.isArray(data.project.elements)) throw new Error('not a Pixel Forge project');
      await PF.assets.importBundle(data.assets);
      const doc = PF.newDoc(data.project);
      doc.id = PF.uid('p'); doc.updatedAt = Date.now();
      PF.walk(doc.elements, (e) => { if (!e.id) e.id = PF.uid('e'); });
      await P.openDoc(doc);
      await P.saveNow(false);
      PF.view.fit();
      PF.toast('Imported “' + doc.name + '”', 'success');
    } catch (e) { PF.toast('Could not open “' + file.name + '” — ' + (e.message || 'invalid file') + '.', 'error'); }
  };
  P.importFilePicker = function () {
    const i = h('input', { type: 'file', accept: '.pixelforge,.json,application/json', style: { display: 'none' } });
    i.onchange = () => { if (i.files[0]) P.importFile(i.files[0]); i.remove(); };
    document.body.appendChild(i); i.click();
  };

  /* ======================= home screen ======================= */
  const home = $('#home');
  const BLANKS = [['Instagram post', 1080, 1080], ['Instagram story', 1080, 1920], ['YouTube thumbnail', 1280, 720], ['Poster', 1800, 2400], ['Flyer (A5)', 1240, 1748], ['Wallpaper', 1920, 1080]];
  let tplCat = 'All';
  function hideHome() { home.classList.add('hidden'); document.body.classList.remove('home-open'); PF.bus.emit('home'); }
  function showHome(mode) {
    home.classList.remove('hidden'); document.body.classList.add('home-open'); PF.bus.emit('home');
    refreshHome();
    if (mode === 'create') { const f = $('#home-name'); if (f) { f.focus(); f.select(); f.scrollIntoView({ block: 'center' }); } }
  }
  PF.showHome = showHome;
  PF.hideHome = hideHome;

  function blankIcon(w, hh) { const k = 34 / Math.max(w, hh); return h('span', { class: 'blank-ic', style: { width: Math.round(w * k) + 'px', height: Math.round(hh * k) + 'px' } }); }
  async function refreshHome() {
    if (home.classList.contains('hidden')) return;
    const projects = await P.list();
    const scrollTop = $('.home-scroll', home) ? $('.home-scroll', home).scrollTop : 0;
    home.innerHTML = '';
    const canClose = !!S.doc;
    const nameIn = h('input', { id: 'home-name', class: 'text-input', value: 'Untitled design', maxlength: 80, 'aria-label': 'Design name' });
    const wIn = h('input', { class: 'text-input', type: 'number', value: 1080, min: 16, max: 8000, 'aria-label': 'Width in pixels' });
    const hIn = h('input', { class: 'text-input', type: 'number', value: 1080, min: 16, max: 8000, 'aria-label': 'Height in pixels' });
    const bgIn = h('input', { type: 'color', class: 'colorin big', value: '#ffffff', 'aria-label': 'Background colour' });
    const create = () => {
      const w = PF.clamp(parseInt(wIn.value, 10) || 0, 16, 8000), hh = PF.clamp(parseInt(hIn.value, 10) || 0, 16, 8000);
      if (!parseInt(wIn.value, 10) || !parseInt(hIn.value, 10)) { PF.toast('Enter a width and height between 16 and 8000 px.', 'error'); return; }
      P.create({ name: nameIn.value.trim() || 'Untitled design', width: w, height: hh, bg: bgIn.value });
    };
    [nameIn, wIn, hIn].forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') create(); }));

    const header = h('header', { class: 'home-top' },
      h('div', { class: 'brand' }, h('img', { src: './assets/logo.svg', alt: '', width: 30, height: 30 }), h('span', null, 'Pixel Forge')),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => P.importFilePicker(), html: PF.icon('upload', 16) + '<span>Open project file</span>' }),
      canClose ? h('button', { class: 'btn primary', onclick: hideHome, html: PF.icon('chevron', 16) + '<span>Back to editor</span>' }) : null);

    const hero = h('section', { class: 'home-hero' },
      h('div', null, h('h1', null, 'Make something worth keeping.'), h('p', null, 'A full design studio that lives in your browser. Start from a blank canvas or a template — your work saves automatically on this device.')),
      h('div', { class: 'create-card' },
        h('h2', null, 'New design'),
        h('label', { class: 'field-label' }, 'Name'), nameIn,
        h('div', { class: 'create-size' }, h('div', null, h('label', { class: 'field-label' }, 'Width'), wIn), h('span', { class: 'times' }, '×'), h('div', null, h('label', { class: 'field-label' }, 'Height'), hIn), h('div', null, h('label', { class: 'field-label' }, 'Fill'), bgIn)),
        h('div', { class: 'blank-grid' }, BLANKS.map((b) => h('button', { class: 'blank', onclick: () => { wIn.value = b[1]; hIn.value = b[2]; nameIn.value = nameIn.value === 'Untitled design' || BLANKS.some((x) => x[0] === nameIn.value) ? b[0] : nameIn.value; } }, blankIcon(b[1], b[2]), h('span', null, b[0]), h('small', null, b[1] + ' × ' + b[2])))),
        h('button', { class: 'btn primary wide', onclick: create, html: PF.icon('plus', 16) + '<span>Create design</span>' })));

    // recent
    const recent = h('section', { class: 'home-sec' }, h('div', { class: 'sec-head' }, h('h2', null, 'Recent projects'), projects.length ? h('span', { class: 'muted' }, projects.length + (projects.length === 1 ? ' project' : ' projects')) : null));
    if (!projects.length) recent.appendChild(h('div', { class: 'empty wide' }, h('div', { class: 'empty-ic', html: PF.icon('folder', 30) }), h('strong', null, 'No projects yet'), h('p', null, 'Pick a template below or create a blank design — it will appear here and save itself as you work.')));
    else recent.appendChild(h('div', { class: 'proj-grid' }, projects.map((p) => {
      const cur = S.doc && S.doc.id === p.id;
      const menuBtn = h('button', { class: 'icon-btn', 'aria-label': 'Project options', html: PF.icon('more', 18), onclick: (e) => { e.stopPropagation(); ui.menu([
        { label: 'Open', icon: 'folder', action: () => P.open(p.id) }, { label: 'Rename…', action: () => P.rename(p.id) }, { label: 'Duplicate', icon: 'copy', action: () => P.duplicate(p.id) },
        { label: 'Save project file', icon: 'download', action: () => P.exportFile(p.id) }, { divider: true }, { label: 'Delete…', icon: 'trash', danger: true, action: () => P.remove(p.id) }], e.currentTarget); } });
      menuBtn.dataset.menu = 'p'; menuBtn.dataset.menuAlign = 'right';
      return h('article', { class: 'proj-card' + (cur ? ' current' : ''), tabindex: 0, onclick: () => P.open(p.id), onkeydown: (e) => { if (e.key === 'Enter') P.open(p.id); } },
        h('div', { class: 'proj-thumb' }, p.thumb ? h('img', { src: p.thumb, alt: 'Preview of ' + p.name }) : h('span', { class: 'muted' }, 'No preview')),
        h('div', { class: 'proj-meta' }, h('div', null, h('strong', null, p.name), h('small', null, p.width + ' × ' + p.height + ' · ' + PF.timeAgo(p.updatedAt) + (cur ? ' · open' : ''))), menuBtn));
    })));

    // templates
    const tplSec = h('section', { class: 'home-sec' }, h('div', { class: 'sec-head' }, h('h2', null, 'Templates'), h('span', { class: 'muted' }, 'Original starter designs — every layer is editable')));
    const chips = h('div', { class: 'chips', role: 'tablist' }, PF.templates.categories.map((c) => h('button', { class: 'chip' + (c === tplCat ? ' on' : ''), role: 'tab', onclick: () => { tplCat = c; refreshHome(); } }, c)));
    tplSec.appendChild(chips);
    const grid = h('div', { class: 'tpl-grid' });
    PF.templates.list.filter((t) => tplCat === 'All' || t.cat === tplCat).forEach((t) => {
      const doc = PF.templates.makeDoc(t);
      const cv = PF.render.thumbnail(doc, 360, 300); cv.className = 'tpl-canvas'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', t.name + ' preview');
      cv.dataset.tpl = t.id;
      grid.appendChild(h('button', { class: 'tpl-card', onclick: () => P.createFromTemplate(t) }, h('div', { class: 'tpl-thumb' }, cv), h('div', { class: 'tpl-meta' }, h('strong', null, t.name), h('small', null, t.cat + ' · ' + t.w + ' × ' + t.h))));
    });
    tplSec.appendChild(grid);

    home.append(header, h('div', { class: 'home-scroll' }, h('div', { class: 'home-inner' }, hero, recent, tplSec)));
    if (scrollTop) $('.home-scroll', home).scrollTop = scrollTop;
  }
  const fontRefresh = PF.debounce(() => { if (!home.classList.contains('hidden') && !document.activeElement.closest('.create-card')) refreshHome(); }, 400);
  PF.bus.on('fonts', fontRefresh);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !home.classList.contains('hidden') && S.doc && !ui.hasModal()) hideHome(); });
})();
