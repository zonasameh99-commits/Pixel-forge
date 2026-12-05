/* PIXEL FORGE — main.js : keyboard shortcuts, clipboard paste, onboarding tour, boot */
(function () {
  'use strict';
  const PF = window.PF, h = PF.h, S = PF.state, ui = PF.ui, ops = PF.ops, $ = PF.$;

  /* ---------- shortcuts ---------- */
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'checkbox' && a.type !== 'color' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable); };
  const homeOpen = () => !$('#home').classList.contains('hidden');
  const TOOL_KEYS = { v: 'select', h: 'hand', t: 'text', r: 'rect', o: 'ellipse', e: 'ellipse', l: 'line', p: 'polygon', s: 'star' };

  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    const mod = e.ctrlKey || e.metaKey, key = e.key, lk = key.toLowerCase();
    if (ui.hasModal()) return;
    if (mod && lk === 's') { e.preventDefault(); if (S.doc) PF.projects.saveNow(true); return; }
    if (mod && lk === 'o') { e.preventDefault(); PF.showHome(); return; }
    if (typing() || homeOpen() || !S.doc) return;

    if (mod) {
      switch (true) {
        case lk === 'z' && !e.shiftKey: e.preventDefault(); PF.history.undo(); return;
        case (lk === 'z' && e.shiftKey) || lk === 'y': e.preventDefault(); PF.history.redo(); return;
        case lk === 'a': e.preventDefault(); ops.selectAll(); return;
        case lk === 'c': if (PF.sel.ids().length) { e.preventDefault(); ops.copy(); PF.toast('Copied', 'info', 1100); } return;
        case lk === 'x': if (PF.sel.ids().length) { e.preventDefault(); ops.cut(); } return;
        case lk === 'd': e.preventDefault(); ops.duplicate(); return;
        case lk === 'g': e.preventDefault(); e.shiftKey ? ops.ungroup() : ops.group(); return;
        case lk === 'e': e.preventDefault(); PF.showExport(); return;
        case key === ']' || key === '}': e.preventDefault(); ops.order(e.shiftKey ? 'front' : 'forward'); return;
        case key === '[' || key === '{': e.preventDefault(); ops.order(e.shiftKey ? 'back' : 'backward'); return;
        case lk === 'l' && e.shiftKey: e.preventDefault(); ops.toggleLock(); return;
        case lk === 'h' && e.shiftKey: e.preventDefault(); ops.toggleVisible(); return;
        case lk === 'r' && e.shiftKey: e.preventDefault(); PF.setPref('rulers', !PF.prefs.rulers); return;
        case key === '0': e.preventDefault(); PF.view.fit(); return;
        case key === '1': e.preventDefault(); PF.view.actual(); return;
        case key === '2': e.preventDefault(); PF.view.fitSelection(); return;
        case key === '=' || key === '+': e.preventDefault(); PF.view.zoomBy(1.25); return;
        case key === '-' || key === '_': e.preventDefault(); PF.view.zoomBy(0.8); return;
        case key === "'": e.preventDefault(); PF.setPref('grid', !PF.prefs.grid); return;
      }
      return;
    }
    if (key === '?' ) { ui.showShortcuts(); return; }
    if (key === 'Delete' || key === 'Backspace') { e.preventDefault(); ops.remove(); return; }
    if (key === 'Escape') {
      if (PF.stage.cancelGesture()) return;
      if (S.cropId) { PF.stage.exitCrop(); return; }
      if (S.tool !== 'select') { PF.setTool('select'); return; }
      PF.sel.clear(); return;
    }
    if (key === 'Enter') {
      if (S.cropId) { PF.stage.exitCrop(); return; }
      const els = PF.sel.els(); if (els.length === 1 && els[0].type === 'text') { e.preventDefault(); PF.stage.startTextEdit(els[0], false); } return;
    }
    if (key.indexOf('Arrow') === 0 && PF.sel.ids().length) {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1;
      ops.nudge(key === 'ArrowLeft' ? -d : key === 'ArrowRight' ? d : 0, key === 'ArrowUp' ? -d : key === 'ArrowDown' ? d : 0);
      return;
    }
    if (e.altKey) return;
    if (lk === 'i') { e.preventDefault(); PF.pickImage(); return; }
    if (lk === 'c') { e.preventDefault(); PF.stage.enterCrop(); return; }
    if (TOOL_KEYS[lk]) { e.preventDefault(); PF.setTool(TOOL_KEYS[lk]); }
  });

  /* ---------- paste (internal elements or images from the OS clipboard) ---------- */
  window.addEventListener('paste', (e) => {
    if (typing() || ui.hasModal() || homeOpen() || !S.doc) return;
    const files = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((f) => /^image\//.test(f.type));
    if (files.length) { e.preventDefault(); ops.importFiles(files); return; }
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (ops.paste()) { e.preventDefault(); return; }
    if (text && text.trim()) { e.preventDefault(); const t = ops.insertText('body'); t.text = text.trim().slice(0, 2000); PF.fitText(t); PF.changed(); PF.commit(); }
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { if (!e.target.closest || !e.target.closest('#stage')) e.preventDefault(); });

  /* ---------- empty-canvas hint ---------- */
  const hint = $('#empty-hint');
  function updateHint() { hint.classList.toggle('on', !!(S.doc && !S.doc.elements.length && !homeOpen())); }
  ['layers', 'doc', 'home'].forEach((ev) => PF.bus.on(ev, updateHint));
  hint.innerHTML = '<div class="hint-card"><strong>A blank canvas</strong><p>Press <kbd>T</kbd> for text, <kbd>R</kbd> for a rectangle, or drop an image here.</p><div class="row-btns"><button class="btn small" data-act="text">Add text</button><button class="btn small" data-act="img">Add image</button><button class="btn small" data-act="tpl">Browse templates</button></div></div>';
  hint.addEventListener('click', (e) => {
    const a = e.target.dataset && e.target.dataset.act;
    if (a === 'text') ops.insertText('heading'); else if (a === 'img') PF.pickImage(); else if (a === 'tpl') PF.showHome();
  });

  /* ---------- onboarding tour ---------- */
  const STEPS = [
    { sel: null, title: 'Welcome to Pixel Forge', text: 'A complete design studio in your browser. Here’s a 30-second tour — you can replay it any time from Help.' },
    { sel: '#toolrail', title: 'Tools', text: 'Pick a tool (or press its key): Select V, Text T, shapes R O L P S, and I for images. Hold Space to pan.' },
    { sel: '#workspace', title: 'The canvas', text: 'Click to select, drag to move, use the handles to resize and rotate. Ctrl/⌘ + scroll zooms, scroll pans. Drag from the rulers to pull out guides.' },
    { sel: '#leftpanel', title: 'Layers, elements & assets', text: 'Reorder layers by dragging, rename with a double-click, lock or hide them. Add shapes and text presets, or reuse images and colour palettes.' },
    { sel: '#rightpanel', title: 'Properties', text: 'Everything about the selection lives here — position, fill, outline, text, shadows. Nothing selected? Edit the canvas size and background.' },
    { sel: '#btn-export', title: 'Save & export', text: 'Your work autosaves on this device. Export PNG, JPEG or SVG at up to 4× — the whole canvas or just the selection. Press ? for all shortcuts.' },
  ];
  let tour = null;
  PF.startTour = function () {
    if (tour) return;
    PF.hideHome();
    let i = 0;
    const spot = h('div', { class: 'tour-spot' }), card = h('div', { class: 'tour-card', role: 'dialog', 'aria-label': 'Quick tour' });
    const wrap = h('div', { class: 'tour' }, spot, card);
    document.body.appendChild(wrap);
    tour = wrap;
    const end = () => { wrap.remove(); tour = null; PF.setPref('onboarded', true); window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', place); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); next(); } };
    const next = () => { if (i >= STEPS.length - 1) end(); else { i++; place(); } };
    function place() {
      const s = STEPS[i];
      card.innerHTML = '';
      card.append(h('div', { class: 'tour-step' }, 'Step ' + (i + 1) + ' of ' + STEPS.length), h('h3', null, s.title), h('p', null, s.text),
        h('div', { class: 'tour-actions' }, h('button', { class: 'btn small', onclick: end }, 'Skip'), i > 0 ? h('button', { class: 'btn small', onclick: () => { i--; place(); } }, 'Back') : null, h('button', { class: 'btn small primary', onclick: next }, i === STEPS.length - 1 ? 'Start creating' : 'Next')));
      const target = s.sel ? $(s.sel) : null;
      const vw = window.innerWidth, vh = window.innerHeight;
      if (target && target.getBoundingClientRect().width > 0) {
        const r = target.getBoundingClientRect();
        Object.assign(spot.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px', opacity: 1 }); spot.classList.remove('none');
        const cw = Math.min(340, vw - 24); card.style.width = cw + 'px';
        let x = r.right + 16, y = r.top + 12;
        if (x + cw > vw - 12) { x = r.left + r.width / 2 - cw / 2; y = r.bottom + 16; }
        if (y + 200 > vh) y = Math.max(12, vh - 220);
        card.style.left = PF.clamp(x, 12, vw - cw - 12) + 'px'; card.style.top = y + 'px';
      } else {
        Object.assign(spot.style, { left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0px', height: '0px', opacity: 1 }); spot.classList.add('none');
        const cw = Math.min(380, vw - 24); card.style.width = cw + 'px'; card.style.left = (vw - cw) / 2 + 'px'; card.style.top = Math.max(24, vh / 2 - 130) + 'px';
      }
      const nb = card.querySelector('.primary'); if (nb) nb.focus({ preventScroll: true });
    }
    window.addEventListener('keydown', onKey, true); window.addEventListener('resize', place);
    place();
  };

  /* ---------- boot ---------- */
  async function boot() {
    PF.bus.emit('history');
    await PF.db.open();
    if (PF.db.mode !== 'idb') PF.toast('Persistent storage is unavailable in this browser — use “Save project file” to keep your work.', 'error', 7000);
    let opened = false;
    if (PF.prefs.lastProject) { try { opened = await PF.projects.open(PF.prefs.lastProject, { quiet: true }); } catch (e) { console.error(e); } }
    if (!opened) PF.showHome();
    else if (!PF.prefs.onboarded) setTimeout(PF.startTour, 700);
    PF.bus.on('doc', () => { if (!PF.prefs.onboarded && !tour) setTimeout(() => { if (!tour && !PF.prefs.onboarded && S.doc) PF.startTour(); }, 900); });
    PF.ready = true;
    document.documentElement.classList.add('ready');
  }
  window.addEventListener('error', (e) => { console.error('Unhandled error:', e.message); });
  window.addEventListener('unhandledrejection', (e) => { console.error('Unhandled rejection:', e.reason); });
  boot();
})();
