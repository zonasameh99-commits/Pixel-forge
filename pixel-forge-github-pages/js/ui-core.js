/* PIXEL FORGE — ui-core.js : toasts, modals, confirm/prompt, dropdown & context menus, tooltips */
(function () {
  'use strict';
  const PF = window.PF, h = PF.h, S = PF.state;
  const ui = (PF.ui = {});
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  ui.isMac = isMac;
  /** pretty shortcut label: k('mod+shift+Z') → Ctrl+Shift+Z / ⌘⇧Z */
  ui.k = function (s) {
    return s.split('+').map((p) => {
      if (p === 'mod') return isMac ? '⌘' : 'Ctrl';
      if (p === 'shift') return isMac ? '⇧' : 'Shift';
      if (p === 'alt') return isMac ? '⌥' : 'Alt';
      return p;
    }).join(isMac ? '' : '+');
  };

  /* ---------- toasts ---------- */
  PF.toast = function (msg, type, ms) {
    const box = PF.$('#toasts');
    if (!box) return;
    type = type || 'info';
    const t = h('div', { class: 'toast ' + type, role: type === 'error' ? 'alert' : 'status' },
      h('span', { class: 'toast-ic', html: PF.icon(type === 'error' ? 'close' : type === 'success' ? 'check' : 'sparkle', 15) }),
      h('span', null, msg));
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 250); }, ms || (type === 'error' ? 5000 : 2600));
  };

  /* ---------- modals ---------- */
  let modalStack = [];
  ui.modal = function (o) {
    const body = h('div', { class: 'modal-body' }, o.body);
    const foot = o.buttons && o.buttons.length ? h('div', { class: 'modal-foot' }) : null;
    const close = (val) => { if (!wrap.parentNode) return; wrap.classList.remove('in'); modalStack = modalStack.filter((m) => m !== api); setTimeout(() => wrap.remove(), 160); if (o.onClose) o.onClose(val); };
    const card = h('div', { class: 'modal' + (o.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title || 'Dialog' },
      h('div', { class: 'modal-head' }, h('h2', null, o.title || ''), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: () => close(null), html: PF.icon('close') })),
      body, foot);
    const wrap = h('div', { class: 'modal-wrap', onpointerdown: (e) => { if (e.target === wrap && !o.persistent) close(null); } }, card);
    const api = { el: card, body, close, wrap };
    (o.buttons || []).forEach((b) => {
      const btn = h('button', { class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), onclick: () => { const r = b.onClick ? b.onClick(api) : null; if (r !== false) close(b.value); } }, b.label);
      foot.appendChild(btn); if (b.primary || b.danger) api.primary = btn;
    });
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('in'));
    modalStack.push(api);
    setTimeout(() => { const f = card.querySelector('[autofocus],input,textarea') || api.primary; if (f && f.focus) f.focus(); }, 30);
    return api;
  };
  ui.closeTopModal = function () { const m = modalStack[modalStack.length - 1]; if (m) { m.close(null); return true; } return false; };
  ui.hasModal = () => modalStack.length > 0;

  ui.confirm = function (o) {
    return new Promise((resolve) => {
      let done = false;
      const fin = (v) => { if (!done) { done = true; resolve(v); } };
      ui.modal({
        title: o.title || 'Are you sure?', body: h('p', { class: 'modal-text' }, o.message || ''),
        buttons: [{ label: o.cancelText || 'Cancel', value: false, onClick: () => fin(false) }, { label: o.confirmText || 'Confirm', danger: !!o.danger, primary: !o.danger, value: true, onClick: () => fin(true) }],
        onClose: () => fin(false),
      });
    });
  };
  ui.prompt = function (o) {
    return new Promise((resolve) => {
      let done = false;
      const input = h('input', { type: 'text', class: 'text-input', value: o.value || '', maxlength: 80, autofocus: true });
      const fin = (v) => { if (!done) { done = true; resolve(v); } };
      const m = ui.modal({
        title: o.title || 'Name', body: [o.label ? h('label', { class: 'field-label' }, o.label) : null, input],
        buttons: [{ label: 'Cancel', onClick: () => fin(null) }, { label: o.confirmText || 'Save', primary: true, onClick: () => { const v = input.value.trim(); if (!v) { input.focus(); return false; } fin(v); } }],
        onClose: () => fin(null),
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { m.primary.click(); } });
      setTimeout(() => input.select(), 40);
    });
  };

  /* ---------- dropdown / context menus ---------- */
  let openMenu = null;
  ui.closeMenu = function () { if (openMenu) { openMenu.remove(); openMenu = null; } };
  /** items: {label, icon, key, action, disabled, checked, divider, header, danger} */
  ui.menu = function (items, anchor) {
    ui.closeMenu();
    const m = h('div', { class: 'menu', role: 'menu' });
    items.forEach((it) => {
      if (it.divider) { m.appendChild(h('div', { class: 'menu-sep' })); return; }
      if (it.header) { m.appendChild(h('div', { class: 'menu-head' }, it.header)); return; }
      const row = h('button', { class: 'menu-item' + (it.danger ? ' danger' : ''), role: 'menuitem', disabled: !!it.disabled, onclick: () => { ui.closeMenu(); if (it.action) it.action(); } },
        h('span', { class: 'menu-ic', html: it.checked ? PF.icon('check', 15) : it.icon ? PF.icon(it.icon, 16) : '' }),
        h('span', { class: 'menu-label' }, it.label),
        it.key ? h('span', { class: 'menu-key' }, it.key) : null);
      m.appendChild(row);
    });
    document.body.appendChild(m);
    let x, y;
    if (anchor && anchor.getBoundingClientRect) { const r = anchor.getBoundingClientRect(); x = r.left; y = r.bottom + 6; if (anchor.dataset.menuAlign === 'right') x = r.right; if (anchor.dataset.menuUp) y = r.top - 6; }
    else { x = anchor.x; y = anchor.y; }
    const mw = m.offsetWidth, mh = m.offsetHeight;
    if (anchor && anchor.dataset && anchor.dataset.menuAlign === 'right') x -= mw;
    if (anchor && anchor.dataset && anchor.dataset.menuUp) y -= mh;
    x = PF.clamp(x, 6, window.innerWidth - mw - 6); y = PF.clamp(y, 6, window.innerHeight - mh - 6);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    openMenu = m;
    const first = m.querySelector('.menu-item:not([disabled])'); if (first && anchor && anchor.getBoundingClientRect) first.focus({ preventScroll: true });
    m.addEventListener('keydown', (e) => {
      const its = PF.$$('.menu-item:not([disabled])', m), i = its.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); its[(i + 1) % its.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); its[(i - 1 + its.length) % its.length].focus(); }
    });
    return m;
  };
  document.addEventListener('pointerdown', (e) => { if (openMenu && !openMenu.contains(e.target) && !(e.target.closest && e.target.closest('[data-menu]'))) ui.closeMenu(); }, true);
  window.addEventListener('blur', ui.closeMenu);
  window.addEventListener('resize', ui.closeMenu);

  /** right-click menu for the canvas / layers */
  ui.canvasMenu = function (x, y) {
    const els = PF.sel.els(), has = els.length > 0, ops = PF.ops, k = ui.k;
    const items = [];
    if (has) {
      items.push(
        { label: 'Cut', icon: 'scissors', key: k('mod+X'), action: ops.cut },
        { label: 'Copy', icon: 'copy', key: k('mod+C'), action: () => { ops.copy(); PF.toast('Copied', 'info', 1200); } },
        { label: 'Paste', icon: 'copy', key: k('mod+V'), action: ops.paste },
        { label: 'Duplicate', icon: 'copy', key: k('mod+D'), action: () => ops.duplicate() },
        { divider: true },
        { label: 'Group', icon: 'group', key: k('mod+G'), action: ops.group, disabled: els.length < 2 },
        { label: 'Ungroup', icon: 'ungroup', key: k('mod+shift+G'), action: ops.ungroup, disabled: !els.some((e) => e.type === 'group') },
        { divider: true },
        { label: 'Bring to front', icon: 'front', key: k('mod+shift+]'), action: () => ops.order('front') },
        { label: 'Bring forward', icon: 'up', key: k('mod+]'), action: () => ops.order('forward') },
        { label: 'Send backward', icon: 'down', key: k('mod+['), action: () => ops.order('backward') },
        { label: 'Send to back', icon: 'back', key: k('mod+shift+['), action: () => ops.order('back') },
        { divider: true },
        { label: 'Flip horizontal', icon: 'flipH', action: () => ops.flip('h') },
        { label: 'Flip vertical', icon: 'flipV', action: () => ops.flip('v') },
        { label: els.every((e) => e.locked) ? 'Unlock' : 'Lock', icon: els.every((e) => e.locked) ? 'unlock' : 'lock', key: k('mod+shift+L'), action: ops.toggleLock },
        { label: els.every((e) => e.visible) ? 'Hide' : 'Show', icon: els.every((e) => e.visible) ? 'eyeOff' : 'eye', key: k('mod+shift+H'), action: ops.toggleVisible },
        { label: 'Save to asset library', icon: 'star', action: ops.saveToLibrary },
        { divider: true },
        { label: 'Delete', icon: 'trash', key: 'Del', danger: true, action: ops.remove }
      );
      if (els.length === 1 && els[0].type === 'image') items.splice(5, 0, { label: 'Crop image', icon: 'crop', key: 'C', action: () => PF.stage.enterCrop(els[0]) }, { divider: true });
    } else {
      items.push(
        { label: 'Paste', icon: 'copy', key: k('mod+V'), action: ops.paste },
        { label: 'Select all', key: k('mod+A'), action: ops.selectAll },
        { divider: true },
        { label: 'Add text', icon: 'text', action: () => ops.insertText('heading') },
        { label: 'Add image…', icon: 'image', action: () => PF.pickImage() },
        { divider: true },
        { label: 'Fit to screen', icon: 'fit', key: k('mod+0'), action: () => PF.view.fit() },
        { label: PF.prefs.grid ? 'Hide grid' : 'Show grid', icon: 'grid', action: () => PF.setPref('grid', !PF.prefs.grid) }
      );
    }
    ui.menu(items, { x, y });
  };

  /* ---------- tooltips ---------- */
  const tip = h('div', { id: 'tooltip', role: 'tooltip' });
  document.body.appendChild(tip);
  let tipT = null;
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    clearTimeout(tipT);
    if (!t || e.pointerType === 'touch') { tip.classList.remove('on'); return; }
    tipT = setTimeout(() => {
      const label = t.dataset.tip, key = t.dataset.key;
      tip.innerHTML = '<span>' + PF.esc(label) + '</span>' + (key ? '<kbd>' + PF.esc(key) + '</kbd>' : '');
      const r = t.getBoundingClientRect();
      tip.classList.add('on');
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      const side = t.dataset.tipSide || 'bottom';
      let x, y;
      if (side === 'right') { x = r.right + 10; y = r.top + r.height / 2 - th / 2; }
      else if (side === 'top') { x = r.left + r.width / 2 - tw / 2; y = r.top - th - 8; }
      else { x = r.left + r.width / 2 - tw / 2; y = r.bottom + 8; }
      tip.style.left = PF.clamp(x, 6, window.innerWidth - tw - 6) + 'px'; tip.style.top = PF.clamp(y, 6, window.innerHeight - th - 6) + 'px';
    }, 380);
  });
  document.addEventListener('pointerdown', () => { clearTimeout(tipT); tip.classList.remove('on'); }, true);
  document.addEventListener('pointerout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) { clearTimeout(tipT); tip.classList.remove('on'); } });
  /** set tooltip on an element */
  ui.tip = function (el, label, key, side) { el.dataset.tip = label; if (key) el.dataset.key = key; if (side) el.dataset.tipSide = side; el.setAttribute('aria-label', label); return el; };

  /* ---------- shortcuts dialog ---------- */
  ui.showShortcuts = function () {
    const k = ui.k;
    const groups = [
      ['Tools', [['Select', 'V'], ['Hand (or hold Space)', 'H'], ['Text', 'T'], ['Rectangle', 'R'], ['Ellipse', 'O'], ['Line', 'L'], ['Polygon', 'P'], ['Star', 'S'], ['Add image', 'I'], ['Crop image', 'C']]],
      ['Edit', [['Undo', k('mod+Z')], ['Redo', k('mod+shift+Z')], ['Copy / Cut / Paste', k('mod+C') + ' / X / V'], ['Duplicate', k('mod+D')], ['Delete', 'Del'], ['Select all', k('mod+A')], ['Group / Ungroup', k('mod+G') + ' / ' + k('mod+shift+G')], ['Lock / Hide', k('mod+shift+L') + ' / ' + k('mod+shift+H')]]],
      ['Arrange', [['Forward / Backward', k('mod+]') + ' / ' + k('mod+[')], ['To front / back', k('mod+shift+]') + ' / ' + k('mod+shift+[')], ['Nudge 1 px / 10 px', 'Arrows / Shift+Arrows'], ['Constrain / from centre', 'Shift / Alt while dragging'], ['Snap off while dragging', k('mod')]]],
      ['View', [['Zoom in / out', k('mod++') + ' / ' + k('mod+-')], ['Fit to screen', k('mod+0')], ['Zoom to 100%', k('mod+1')], ['Zoom to selection', k('mod+2')], ['Pan', 'Scroll or hold Space'], ['Zoom', k('mod') + ' + scroll or pinch'], ['Grid / Rulers', k("mod+'") + ' / ' + k('mod+shift+R')]]],
      ['Project', [['Save now', k('mod+S')], ['Export', k('mod+E')], ['Projects home', k('mod+O')], ['This list', '?']]],
    ];
    const body = h('div', { class: 'shortcut-grid' }, groups.map((g) => h('section', null, h('h3', null, g[0]), g[1].map((r) => h('div', { class: 'sc-row' }, h('span', null, r[0]), h('kbd', null, r[1]))))));
    ui.modal({ title: 'Keyboard shortcuts', body, wide: true, buttons: [{ label: 'Done', primary: true }] });
  };

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (openMenu) { ui.closeMenu(); e.stopPropagation(); } else if (ui.hasModal()) { ui.closeTopModal(); e.stopPropagation(); } } }, true);
})();
