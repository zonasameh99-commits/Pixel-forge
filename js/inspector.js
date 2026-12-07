/* PIXEL FORGE — inspector.js : contextual properties panel (canvas / selection / crop) */
(function () {
  'use strict';
  const PF = window.PF, h = PF.h, S = PF.state, ui = PF.ui, ops = PF.ops, G = PF.geo;
  const root = PF.$('#inspector');
  let refreshers = [], lastKey = '';

  const PRESETS = [['Instagram post', 1080, 1080], ['Instagram story', 1080, 1920], ['YouTube thumbnail', 1280, 720], ['Facebook cover', 1640, 924], ['Poster 18×24', 1800, 2400], ['Flyer A5', 1240, 1748], ['A4 document', 1240, 1754], ['Desktop wallpaper', 1920, 1080], ['Phone wallpaper', 1170, 2532]];

  /* ---------- control factories ---------- */
  const reg = (fn) => { refreshers.push(fn); fn(); };
  const sec = (title, ...kids) => h('section', { class: 'isec' }, title ? h('h3', null, title) : null, ...kids);
  const row = (label, ...kids) => h('div', { class: 'irow' }, label ? h('label', null, label) : null, h('div', { class: 'ictl' }, ...kids));

  function numField(o) {
    const input = h('input', { type: 'number', class: 'num', step: o.step || 1, min: o.min, max: o.max, 'aria-label': o.label });
    const lab = h('span', { class: 'numlab', title: 'Drag to scrub' }, o.label);
    const wrap = h('label', { class: 'numwrap' + (o.wide ? ' wide' : '') }, lab, input, o.suffix ? h('em', null, o.suffix) : null);
    const apply = (v) => { if (isNaN(v)) return; v = PF.clamp(v, o.min == null ? -1e6 : o.min, o.max == null ? 1e6 : o.max); o.set(v); PF.changed(); };
    input.addEventListener('input', () => apply(parseFloat(input.value)));
    input.addEventListener('change', () => { PF.commit(); });
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); });
    lab.addEventListener('pointerdown', (e) => {
      e.preventDefault(); lab.setPointerCapture(e.pointerId);
      const x0 = e.clientX, v0 = parseFloat(input.value) || 0, st = o.step || 1;
      const mv = (ev) => { const d = Math.round((ev.clientX - x0) / 3) * (ev.shiftKey ? st * 10 : st); apply(v0 + d); input.value = PF.round(o.get(), 2); };
      const up = () => { lab.removeEventListener('pointermove', mv); lab.removeEventListener('pointerup', up); PF.commit(); };
      lab.addEventListener('pointermove', mv); lab.addEventListener('pointerup', up);
    });
    reg(() => { if (document.activeElement !== input) { const v = o.get(); input.value = v == null ? '' : PF.round(v, o.dec == null ? 2 : o.dec); } input.disabled = !!(o.disabled && o.disabled()); });
    return wrap;
  }
  function slider(o) {
    const r = h('input', { type: 'range', min: o.min, max: o.max, step: o.step || 1, class: 'range', 'aria-label': o.label });
    const val = h('span', { class: 'rval' });
    r.addEventListener('input', () => { o.set(parseFloat(r.value)); val.textContent = fmt(parseFloat(r.value)); PF.changed(); });
    r.addEventListener('change', () => PF.commit());
    const fmt = (v) => (o.pct ? Math.round(v * 100) + '%' : PF.round(v, 1) + (o.unit || ''));
    reg(() => { r.value = o.get(); val.textContent = fmt(o.get()); });
    return h('div', { class: 'slider' }, r, val);
  }
  function colorField(o) {
    const c = h('input', { type: 'color', class: 'colorin', 'aria-label': o.label || 'Colour' });
    const t = h('input', { type: 'text', class: 'hex', maxlength: 7, spellcheck: false, 'aria-label': 'Hex colour' });
    c.addEventListener('input', () => { o.set(c.value); t.value = c.value; PF.changed(); });
    c.addEventListener('change', () => { PF.commit(); PF.setPref('recentColors', [c.value].concat(PF.prefs.recentColors.filter((x) => x !== c.value)).slice(0, 12)); });
    t.addEventListener('change', () => { const v = PF.normHex(t.value); if (!v) { t.value = o.get(); PF.toast('Use a hex colour like #c6ff3d', 'error'); return; } o.set(v); c.value = v; t.value = v; PF.changed(); PF.commit(); });
    t.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') t.blur(); });
    reg(() => { const v = o.get() || '#000000'; c.value = v; if (document.activeElement !== t) t.value = v; });
    return h('div', { class: 'colorfield' }, c, t);
  }
  function seg(opts, get, set, aria) {
    const wrap = h('div', { class: 'seg', role: 'group', 'aria-label': aria || '' });
    const btns = opts.map((o) => { const b = h('button', { class: 'segbtn', 'aria-label': o.label || o.tip, html: o.icon ? PF.icon(o.icon, 15) : '', onclick: () => { set(o.value); PF.structure(); PF.commit(); } }, o.icon ? null : o.label); if (o.tip) ui.tip(b, o.tip, '', 'top'); wrap.appendChild(b); return [b, o.value]; });
    reg(() => btns.forEach(([b, v]) => { const on = get() === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }));
    return wrap;
  }
  function toggleBtn(icon, tip, get, set) {
    const b = h('button', { class: 'segbtn solo', html: PF.icon(icon, 15), onclick: () => { set(!get()); PF.structure(); PF.commit(); } }); ui.tip(b, tip, '', 'top');
    reg(() => { b.classList.toggle('on', !!get()); b.setAttribute('aria-pressed', String(!!get())); });
    return b;
  }
  function selectField(opts, get, set) {
    const s = h('select', { class: 'select' }, opts.map((o) => h('option', { value: o[0] }, o[1])));
    s.addEventListener('change', () => { set(s.value); PF.structure(); PF.commit(); });
    s.addEventListener('keydown', (e) => e.stopPropagation());
    reg(() => { s.value = String(get()); });
    return s;
  }
  const iconBtn = (icon, tip, fn, key) => { const b = h('button', { class: 'icon-btn', html: PF.icon(icon, 16), onclick: fn }); ui.tip(b, tip, key, 'top'); return b; };

  /* ---------- sections ---------- */
  function alignSection(els) {
    const a = [['alignL', 'Align left', 'left'], ['alignCH', 'Align centre', 'centerH'], ['alignR', 'Align right', 'right'], ['alignT', 'Align top', 'top'], ['alignCV', 'Align middle', 'middle'], ['alignB', 'Align bottom', 'bottom']];
    const kids = a.map((x) => iconBtn(x[0], x[1] + (els.length === 1 ? ' to canvas' : ''), () => ops.align(x[2])));
    kids.push(h('span', { class: 'vsep' }), iconBtn('distH', 'Distribute horizontally', () => ops.distribute('h')), iconBtn('distV', 'Distribute vertically', () => ops.distribute('v')));
    kids.forEach((b, i) => { if (i >= 7) b.disabled = els.length < 3; });
    return sec('Align', h('div', { class: 'btnrow' }, kids));
  }
  function arrangeSection(els) {
    const k = ui.k;
    return sec('Arrange', h('div', { class: 'btnrow' },
      iconBtn('front', 'Bring to front', () => ops.order('front'), k('mod+shift+]')), iconBtn('up', 'Bring forward', () => ops.order('forward'), k('mod+]')),
      iconBtn('down', 'Send backward', () => ops.order('backward'), k('mod+[')), iconBtn('back', 'Send to back', () => ops.order('back'), k('mod+shift+[')),
      h('span', { class: 'vsep' }), iconBtn('flipH', 'Flip horizontal', () => ops.flip('h')), iconBtn('flipV', 'Flip vertical', () => ops.flip('v')),
      h('span', { class: 'vsep' }), iconBtn(els.every((e) => e.locked) ? 'lock' : 'unlock', els.every((e) => e.locked) ? 'Unlock' : 'Lock', () => ops.toggleLock(), k('mod+shift+L')),
      iconBtn('copy', 'Duplicate', () => ops.duplicate(), k('mod+D')), iconBtn('trash', 'Delete', () => ops.remove(), 'Del')));
  }
  function transformSection(el) {
    const wset = (v) => { if (el.lockAspect && el.w > 0 && el.h > 0 && el.type !== 'text' && el.type !== 'line') PF.setSize(el, v, v * (el.h / el.w)); else PF.setSize(el, v, el.h); };
    const hset = (v) => { if (el.lockAspect && el.w > 0 && el.h > 0) PF.setSize(el, v * (el.w / el.h), v); else PF.setSize(el, el.w, v); };
    const lock = toggleBtn('link', 'Keep proportions', () => el.lockAspect, (v) => { el.lockAspect = v; });
    return sec('Position & size', h('div', { class: 'grid2' },
      numField({ label: 'X', get: () => el.x, set: (v) => { el.x = v; }, step: 1 }), numField({ label: 'Y', get: () => el.y, set: (v) => { el.y = v; }, step: 1 }),
      numField({ label: 'W', get: () => el.w, set: wset, min: 1, step: 1 }),
      el.type === 'line' ? h('span') : numField({ label: 'H', get: () => el.h, set: hset, min: 1, step: 1, disabled: () => el.type === 'text' }),
      numField({ label: '∠', get: () => el.rotation || 0, set: (v) => { el.rotation = PF.normDeg(v); }, min: -180, max: 180, suffix: '°' }), el.type === 'line' ? h('span') : lock));
  }
  function fillSection(els) {
    const e0 = els[0], each = (fn) => els.forEach(fn);
    const body = h('div', { class: 'stack' });
    const types = [{ label: 'None', value: 'none' }, { label: 'Solid', value: 'solid' }, { label: 'Linear', value: 'linear' }, { label: 'Radial', value: 'radial' }];
    body.appendChild(seg(types, () => e0.fill.type, (v) => each((e) => { e.fill.type = v; }), 'Fill type'));
    const t = e0.fill.type;
    if (t !== 'none') {
      body.appendChild(row(t === 'solid' ? 'Colour' : 'From', colorField({ get: () => e0.fill.color, set: (v) => each((e) => { e.fill.color = v; }), label: 'Fill colour' })));
      if (t !== 'solid') {
        body.appendChild(row('To', colorField({ get: () => e0.fill.color2, set: (v) => each((e) => { e.fill.color2 = v; }), label: 'Gradient end colour' })));
        if (t === 'linear') body.appendChild(row('Angle', slider({ label: 'Gradient angle', min: 0, max: 360, get: () => e0.fill.angle, set: (v) => each((e) => { e.fill.angle = v; }), unit: '°' })));
        body.appendChild(h('button', { class: 'link-btn', onclick: () => { each((e) => { const a = e.fill.color; e.fill.color = e.fill.color2; e.fill.color2 = a; }); PF.changed(); PF.commit(); PF.bus.emit('inspector'); } }, 'Swap colours'));
      }
      if (S.doc.palette.length) body.appendChild(h('div', { class: 'swatches mini' }, S.doc.palette.map((c) => h('button', { class: 'swatch', style: { background: c }, 'aria-label': 'Apply ' + c, onclick: () => PF.applyColor(c) }))));
    }
    return sec('Fill', body);
  }
  function strokeSection(els) {
    const e0 = els[0], each = (fn) => els.forEach(fn), isLine = els.every((e) => e.type === 'line');
    const body = h('div', { class: 'stack' });
    if (!isLine) body.appendChild(row('Outline', seg([{ label: 'Off', value: false }, { label: 'On', value: true }], () => !!e0.stroke.on, (v) => each((e) => { e.stroke.on = v; }), 'Outline')));
    if (isLine || e0.stroke.on) {
      body.appendChild(row('Colour', colorField({ get: () => e0.stroke.color, set: (v) => each((e) => { e.stroke.color = v; }), label: 'Stroke colour' })));
      body.appendChild(row('Weight', slider({ label: 'Stroke weight', min: 1, max: 80, get: () => e0.stroke.width, set: (v) => each((e) => { e.stroke.width = v; }), unit: ' px' })));
      body.appendChild(row('Style', selectField([['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], () => e0.stroke.dash, (v) => each((e) => { e.stroke.dash = v; }))));
    }
    return sec(isLine ? 'Line' : 'Outline', body);
  }
  function shapeSection(els) {
    const e0 = els[0], each = (fn) => els.forEach(fn), kids = [];
    if (els.every((e) => e.type === 'rect' || e.type === 'image')) kids.push(row('Corners', slider({ label: 'Corner radius', min: 0, max: 400, get: () => e0.radius || 0, set: (v) => each((e) => { e.radius = v; }), unit: ' px' })));
    if (els.every((e) => e.type === 'polygon')) kids.push(row('Sides', slider({ label: 'Polygon sides', min: 3, max: 12, get: () => e0.sides, set: (v) => each((e) => { e.sides = v; }) })));
    if (els.every((e) => e.type === 'star')) { kids.push(row('Points', slider({ label: 'Star points', min: 3, max: 24, get: () => e0.points, set: (v) => each((e) => { e.points = v; }) }))); kids.push(row('Depth', slider({ label: 'Star depth', min: 0.15, max: 0.95, step: 0.01, get: () => e0.inner, set: (v) => each((e) => { e.inner = v; }), pct: true }))); }
    return kids.length ? sec('Shape', h('div', { class: 'stack' }, kids)) : null;
  }
  function textSection(els) {
    const e0 = els[0], each = (fn) => els.forEach((e) => { fn(e); PF.fitText(e); });
    const body = h('div', { class: 'stack' });
    if (els.length === 1) {
      const ta = h('textarea', { class: 'textarea', rows: 3, 'aria-label': 'Text content' });
      ta.addEventListener('input', () => { e0.text = ta.value; PF.fitText(e0); PF.changed(); PF.bus.emit('layers'); });
      ta.addEventListener('change', () => PF.commit());
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      reg(() => { if (document.activeElement !== ta) ta.value = e0.text; });
      body.appendChild(ta);
    }
    body.appendChild(row('Font', selectField(PF.FONTS.map((f) => [f.n, f.n]), () => e0.family, (v) => { each((e) => { e.family = v; }); PF.fonts.ensure(v, e0.weight, e0.italic); })));
    body.appendChild(h('div', { class: 'grid2' },
      numField({ label: 'Size', get: () => e0.size, set: (v) => each((e) => { e.size = v; }), min: 4, max: 800, suffix: 'px' }),
      selectField([[100, 'Thin'], [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold'], [900, 'Black']], () => e0.weight, (v) => { each((e) => { e.weight = +v; }); PF.fonts.ensure(e0.family, +v, e0.italic); })));
    body.appendChild(h('div', { class: 'btnrow' },
      toggleBtn('italic', 'Italic', () => e0.italic, (v) => each((e) => { e.italic = v; })), toggleBtn('underline', 'Underline', () => e0.underline, (v) => each((e) => { e.underline = v; })), toggleBtn('caps', 'Uppercase', () => e0.upper, (v) => each((e) => { e.upper = v; })),
      h('span', { class: 'vsep' }), seg([{ icon: 'tl', value: 'left', tip: 'Align left' }, { icon: 'tc', value: 'center', tip: 'Align centre' }, { icon: 'tr', value: 'right', tip: 'Align right' }], () => e0.align, (v) => each((e) => { e.align = v; }), 'Text alignment')));
    body.appendChild(row('Line height', slider({ label: 'Line height', min: 0.8, max: 3, step: 0.05, get: () => e0.lineHeight, set: (v) => each((e) => { e.lineHeight = v; }) })));
    body.appendChild(row('Spacing', slider({ label: 'Letter spacing', min: -10, max: 60, step: 0.5, get: () => e0.spacing, set: (v) => each((e) => { e.spacing = v; }), unit: ' px' })));
    return sec('Text', body);
  }
  function imageSection(el) {
    const replace = h('button', { class: 'btn small', onclick: () => { const i = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } }); i.onchange = async () => { if (!i.files[0]) return; try { const a = await PF.assets.fromFile(i.files[0]); el.assetId = a.id; el.crop = { x: 0, y: 0, w: 1, h: 1 }; el.h = Math.round(el.w * a.h / a.w); PF.changed(); PF.commit(); } catch (e) { PF.toast(e.message, 'error'); } i.remove(); }; document.body.appendChild(i); i.click(); } }, 'Replace');
    const crop = h('button', { class: 'btn small primary', onclick: () => PF.stage.enterCrop(el) }, 'Crop');
    const reset = h('button', { class: 'btn small', onclick: () => { const a = PF.assets.get(el.assetId); const c = el.crop; el.crop = { x: 0, y: 0, w: 1, h: 1 }; if (a) el.h = Math.round(el.w * a.h / a.w); PF.changed(); PF.commit(); } }, 'Reset crop');
    return sec('Image', h('div', { class: 'row-btns' }, crop, reset, replace));
  }
  function shadowSection(els) {
    const e0 = els[0], each = (fn) => els.forEach(fn), body = h('div', { class: 'stack' });
    body.appendChild(row('Drop shadow', seg([{ label: 'Off', value: false }, { label: 'On', value: true }], () => !!e0.shadow.on, (v) => each((e) => { e.shadow.on = v; }), 'Shadow')));
    if (e0.shadow.on) {
      body.appendChild(row('Colour', colorField({ get: () => e0.shadow.color, set: (v) => each((e) => { e.shadow.color = v; }), label: 'Shadow colour' })));
      body.appendChild(row('Opacity', slider({ label: 'Shadow opacity', min: 0, max: 1, step: 0.01, pct: true, get: () => e0.shadow.alpha, set: (v) => each((e) => { e.shadow.alpha = v; }) })));
      body.appendChild(row('Blur', slider({ label: 'Shadow blur', min: 0, max: 120, get: () => e0.shadow.blur, set: (v) => each((e) => { e.shadow.blur = v; }), unit: ' px' })));
      body.appendChild(h('div', { class: 'grid2' }, numField({ label: 'X', get: () => e0.shadow.x, set: (v) => each((e) => { e.shadow.x = v; }) }), numField({ label: 'Y', get: () => e0.shadow.y, set: (v) => each((e) => { e.shadow.y = v; }) })));
    }
    return sec('Shadow', body);
  }

  /* ---------- canvas (nothing selected) ---------- */
  function canvasPanel() {
    const d = S.doc, kids = [];
    const presetSel = h('select', { class: 'select', 'aria-label': 'Canvas size preset' }, h('option', { value: '' }, 'Custom size'), PRESETS.map((p) => h('option', { value: p[1] + 'x' + p[2] }, p[0] + ' — ' + p[1] + '×' + p[2])));
    const setSize = (w, hh) => { d.width = Math.round(PF.clamp(w, 16, 8000)); d.height = Math.round(PF.clamp(hh, 16, 8000)); PF.view.fit(); PF.changed(); };
    presetSel.addEventListener('change', () => { if (!presetSel.value) return; const [w, hh] = presetSel.value.split('x').map(Number); setSize(w, hh); PF.commit(); });
    reg(() => { const key = d.width + 'x' + d.height; presetSel.value = PRESETS.some((p) => p[1] + 'x' + p[2] === key) ? key : ''; });
    kids.push(sec('Canvas', h('div', { class: 'stack' }, presetSel, h('div', { class: 'grid2' }, numField({ label: 'W', get: () => d.width, set: (v) => setSize(v, d.height), min: 16, max: 8000, dec: 0 }), numField({ label: 'H', get: () => d.height, set: (v) => setSize(d.width, v), min: 16, max: 8000, dec: 0 })))));
    const bgBody = h('div', { class: 'stack' });
    bgBody.appendChild(seg([{ label: 'None', value: 'transparent' }, { label: 'Solid', value: 'solid' }, { label: 'Linear', value: 'linear' }, { label: 'Radial', value: 'radial' }, { label: 'Image', value: 'image' }], () => d.bg.type, (v) => { d.bg.type = v; }, 'Background type'));
    if (d.bg.type === 'solid' || d.bg.type === 'linear' || d.bg.type === 'radial' || d.bg.type === 'image') {
      bgBody.appendChild(row(d.bg.type === 'solid' ? 'Colour' : d.bg.type === 'image' ? 'Behind' : 'From', colorField({ get: () => d.bg.color, set: (v) => { d.bg.color = v; }, label: 'Background colour' })));
    }
    if (d.bg.type === 'linear' || d.bg.type === 'radial') {
      bgBody.appendChild(row('To', colorField({ get: () => d.bg.color2, set: (v) => { d.bg.color2 = v; }, label: 'Background end colour' })));
      if (d.bg.type === 'linear') bgBody.appendChild(row('Angle', slider({ label: 'Gradient angle', min: 0, max: 360, get: () => d.bg.angle, set: (v) => { d.bg.angle = v; }, unit: '°' })));
    }
    if (d.bg.type === 'image') {
      bgBody.appendChild(row('Fit', selectField([['cover', 'Fill'], ['contain', 'Fit'], ['stretch', 'Stretch']], () => d.bg.fit || 'cover', (v) => { d.bg.fit = v; })));
      bgBody.appendChild(h('button', { class: 'btn small', onclick: () => { const i = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } }); i.onchange = async () => { if (!i.files[0]) return; try { const a = await PF.assets.fromFile(i.files[0]); d.bg.assetId = a.id; PF.changed(); PF.commit(); PF.bus.emit('inspector-rebuild'); } catch (e) { PF.toast(e.message, 'error'); } i.remove(); }; document.body.appendChild(i); i.click(); } }, d.bg.assetId ? 'Replace image' : 'Choose image…'));
    }
    kids.push(sec('Background', bgBody));
    kids.push(sec('Grid & guides', h('div', { class: 'stack' },
      row('Show grid', seg([{ label: 'Off', value: false }, { label: 'On', value: true }], () => !!PF.prefs.grid, (v) => PF.setPref('grid', v), 'Grid')),
      row('Snap to grid', seg([{ label: 'Off', value: false }, { label: 'On', value: true }], () => !!PF.prefs.snapGrid, (v) => PF.setPref('snapGrid', v), 'Snap to grid')),
      h('div', { class: 'grid2' }, numField({ label: 'Grid', get: () => PF.prefs.gridSize, set: (v) => PF.setPref('gridSize', Math.max(5, Math.round(v))), min: 5, max: 500, dec: 0, suffix: 'px' }),
        h('button', { class: 'btn small', disabled: !d.guides.length, onclick: () => { d.guides = []; PF.changed(); PF.commit(); PF.bus.emit('inspector-rebuild'); } }, 'Clear guides (' + d.guides.length + ')')))));
    kids.push(sec('Project colours', h('div', { class: 'swatches' }, d.palette.map((c) => h('button', { class: 'swatch', style: { background: c }, 'aria-label': 'Use ' + c + ' as background', onclick: () => PF.applyColor(c) }))), h('p', { class: 'hint' }, 'Select a layer first to colour it. Manage palettes in the Assets tab.')));
    return kids;
  }

  function cropPanel(el) {
    return [sec('Cropping image', h('p', { class: 'hint' }, 'Drag the handles to trim the picture, or drag inside to reposition it within the frame.'),
      h('div', { class: 'row-btns' },
        h('button', { class: 'btn small primary', onclick: () => PF.stage.exitCrop() }, 'Done'),
        h('button', { class: 'btn small', onclick: () => { const a = PF.assets.get(el.assetId); el.crop = { x: 0, y: 0, w: 1, h: 1 }; if (a) el.h = Math.round(el.w * a.h / a.w); PF.changed(); PF.commit(); } }, 'Reset crop'))),
      transformSection(el)];
  }

  /* ---------- build / refresh ---------- */
  function keyFor() {
    const els = PF.sel.els();
    return [els.map((e) => [e.id, e.type, e.fill && e.fill.type, e.stroke && e.stroke.on, e.shadow && e.shadow.on, e.locked, e.lockAspect].join(':')).join('|'), S.cropId, S.doc && S.doc.bg.type, PF.prefs.snapGrid, S.doc && S.doc.guides.length, S.doc && S.doc.palette.length].join('#');
  }
  function build() {
    refreshers = []; root.innerHTML = '';
    if (!S.doc) return;
    const els = PF.sel.els();
    lastKey = keyFor();
    if (!els.length) { root.appendChild(h('div', { class: 'ihead' }, h('strong', null, 'Canvas'), h('span', null, S.doc.width + ' × ' + S.doc.height))); canvasPanel().forEach((s) => s && root.appendChild(s)); return; }
    const one = els.length === 1 ? els[0] : null;
    const sameType = els.every((e) => e.type === els[0].type);
    root.appendChild(h('div', { class: 'ihead' }, h('strong', null, one ? PF.elName(one) : els.length + ' layers selected'), h('span', null, one ? PF.TYPE_NAMES[one.type] + (one.locked ? ' · locked' : '') : '')));
    if (S.cropId && one) { cropPanel(one).forEach((s) => root.appendChild(s)); return; }
    if (els.some((e) => e.locked) && els.every((e) => e.locked)) root.appendChild(h('div', { class: 'notice' }, 'This layer is locked. ', h('button', { class: 'link-btn', onclick: () => ops.toggleLock() }, 'Unlock'), ' to edit it.'));
    root.appendChild(alignSection(els));
    root.appendChild(arrangeSection(els));
    if (one) root.appendChild(transformSection(one));
    root.appendChild(sec('Appearance', row('Opacity', slider({ label: 'Opacity', min: 0, max: 1, step: 0.01, pct: true, get: () => els[0].opacity, set: (v) => els.forEach((e) => { e.opacity = v; }) }))));
    if (sameType && els[0].type === 'text') root.appendChild(textSection(els));
    if (sameType && els[0].type === 'image' && one) root.appendChild(imageSection(one));
    const fillable = els.filter((e) => ['rect', 'ellipse', 'polygon', 'star', 'arrow', 'heart', 'text'].indexOf(e.type) >= 0);
    if (fillable.length === els.length) root.appendChild(fillSection(els));
    const sh = shapeSection(els); if (sh) root.appendChild(sh);
    if (els.every((e) => e.type !== 'group')) root.appendChild(strokeSection(els));
    root.appendChild(shadowSection(els));
    if (one && one.type === 'group') root.appendChild(sec('Group', h('p', { class: 'hint' }, 'Contains ' + one.children.length + ' layers.'), h('button', { class: 'btn small', onclick: () => ops.ungroup() }, 'Ungroup')));
    root.appendChild(sec('', h('button', { class: 'btn small wide', onclick: () => ops.saveToLibrary() }, 'Save to asset library')));
  }
  function refresh() { if (keyFor() !== lastKey) { build(); return; } refreshers.forEach((fn) => fn()); }
  PF.bus.on('selection', build); PF.bus.on('doc', build); PF.bus.on('doc-props', build); PF.bus.on('inspector-rebuild', build);
  PF.bus.on('inspector', PF.raf(refresh));
  PF.bus.on('history', () => { if (S.doc) refresh(); });
})();
