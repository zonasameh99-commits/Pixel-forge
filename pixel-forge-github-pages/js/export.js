/* PIXEL FORGE — export.js : PNG / JPEG / SVG export of the canvas or the selection */
(function () {
  'use strict';
  const PF = window.PF, h = PF.h, S = PF.state, G = PF.geo, ui = PF.ui;
  const MAX_SIDE = 16384, MAX_AREA = 200e6;

  /* ---------- region + element selection ---------- */
  function plan(scope) {
    const d = S.doc;
    if (scope === 'selection') {
      const els = PF.sel.els().filter((e) => e.visible);
      if (!els.length) return null;
      const b = G.union(els);
      return { els, x: Math.floor(b.x), y: Math.floor(b.y), w: Math.max(1, Math.ceil(b.w)), h: Math.max(1, Math.ceil(b.h)), bg: false };
    }
    return { els: d.elements, x: 0, y: 0, w: d.width, h: d.height, bg: true };
  }

  /* ---------- raster ---------- */
  async function renderCanvas(o) {
    const d = S.doc, p = plan(o.scope);
    if (!p) throw new Error('Select at least one visible layer first.');
    const W = Math.round(p.w * o.scale), H = Math.round(p.h * o.scale);
    if (W > MAX_SIDE || H > MAX_SIDE || W * H > MAX_AREA) throw new Error('That output (' + W + ' × ' + H + ') is too large for the browser. Choose a lower scale.');
    await PF.assets.preload(d);
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* ignore */ } }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Could not create the export canvas.');
    if (o.format === 'jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); }
    ctx.scale(o.scale, o.scale); ctx.translate(-p.x, -p.y);
    if (p.bg) PF.render.renderDoc(ctx, d, { scale: o.scale, bg: !(o.transparent && o.format === 'png') });
    else PF.render.drawElements(ctx, p.els, { scale: o.scale });
    return c;
  }

  /* ---------- SVG ---------- */
  function svgFor(o) {
    const d = S.doc, p = plan(o.scope);
    if (!p) throw new Error('Select at least one visible layer first.');
    const defs = []; let n = 0;
    const num = (v) => Math.round(v * 1000) / 1000;
    const paint = (fill, w, hh) => {
      if (!fill || fill.type === 'none') return 'none';
      if (fill.type === 'solid') return fill.color;
      const id = 'pf' + ++n, stops = '<stop offset="0" stop-color="' + fill.color + '"/><stop offset="1" stop-color="' + (fill.color2 || fill.color) + '"/>';
      if (fill.type === 'radial') defs.push('<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + num(w / 2) + '" cy="' + num(hh / 2) + '" r="' + num(Math.max(w, hh) / 2 || 1) + '">' + stops + '</radialGradient>');
      else {
        const a = PF.rad(fill.angle || 0), dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(w * dx) + Math.abs(hh * dy), cx = w / 2, cy = hh / 2;
        defs.push('<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + num(cx - dx * len / 2) + '" y1="' + num(cy - dy * len / 2) + '" x2="' + num(cx + dx * len / 2) + '" y2="' + num(cy + dy * len / 2) + '">' + stops + '</linearGradient>');
      }
      return 'url(#' + id + ')';
    };
    const strokeAttrs = (el) => {
      if (!el.stroke || !el.stroke.on || el.stroke.width <= 0) return ' stroke="none"';
      const w = el.stroke.width, dash = el.stroke.dash === 'dashed' ? ' stroke-dasharray="' + w * 3 + ' ' + w * 2 + '"' : el.stroke.dash === 'dotted' ? ' stroke-dasharray="0.01 ' + w * 2 + '"' : '';
      return ' stroke="' + el.stroke.color + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="' + (el.type === 'line' || el.stroke.dash === 'dotted' ? 'round' : 'butt') + '"' + dash;
    };
    const shadowFilter = (el) => {
      const s = el.shadow;
      if (!s || !s.on) return '';
      const id = 'pf' + ++n, a = PF.rad(el.rotation || 0), c = Math.cos(a), si = Math.sin(a);
      let dx = s.x * c + s.y * si, dy = -s.x * si + s.y * c;
      if (el.flipX) dx = -dx; if (el.flipY) dy = -dy;
      defs.push('<filter id="' + id + '" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feDropShadow dx="' + num(dx) + '" dy="' + num(dy) + '" stdDeviation="' + num(s.blur / 2) + '" flood-color="' + s.color + '" flood-opacity="' + s.alpha + '"/></filter>');
      return ' filter="url(#' + id + ')"';
    };
    const node = (el) => {
      if (!el.visible) return '';
      const tf = 'translate(' + num(el.x + el.w / 2) + ' ' + num(el.y + el.h / 2) + ')' + (el.rotation ? ' rotate(' + el.rotation + ')' : '') + (el.flipX || el.flipY ? ' scale(' + (el.flipX ? -1 : 1) + ' ' + (el.flipY ? -1 : 1) + ')' : '') + ' translate(' + num(-el.w / 2) + ' ' + num(-el.h / 2) + ')';
      const op = el.opacity < 1 ? ' opacity="' + num(el.opacity) + '"' : '';
      const head = '<g transform="' + tf + '"' + op + '>';
      let body = '';
      if (el.type === 'group') body = el.children.map(node).join('');
      else if (el.type === 'text') {
        const L = PF.layoutText(el), fam = PF.fonts.stack(el.family).replace(/"/g, "'");
        const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start', x = el.align === 'center' ? el.w / 2 : el.align === 'right' ? el.w : 0;
        const fillv = paint(el.fill, el.w, L.h);
        const attrs = ' font-family="' + fam + '" font-size="' + el.size + '" font-weight="' + el.weight + '"' + (el.italic ? ' font-style="italic"' : '') + (el.spacing ? ' letter-spacing="' + el.spacing + '"' : '') + (el.underline ? ' text-decoration="underline"' : '') + ' text-anchor="' + anchor + '" dominant-baseline="central" fill="' + fillv + '"' + strokeAttrs(el).replace('stroke="none"', '') + (el.stroke.on ? ' paint-order="stroke"' : '');
        body = '<g' + shadowFilter(el) + ' xml:space="preserve">' + L.lines.map((ln, i) => ln.t ? '<text x="' + num(x) + '" y="' + num((i + 0.5) * L.lh) + '"' + attrs + '>' + PF.esc(ln.t) + '</text>' : '').join('') + '</g>';
      } else if (el.type === 'image') {
        const a = PF.assets.get(el.assetId), d0 = PF.shapePath(el);
        if (a) {
          const c = el.crop, fw = el.w / c.w, fh = el.h / c.h, cid = 'pf' + ++n;
          defs.push('<clipPath id="' + cid + '"><path d="' + d0 + '"/></clipPath>');
          body = '<g' + shadowFilter(el) + '><g clip-path="url(#' + cid + ')"><image href="' + a.dataURL + '" x="' + num(-c.x * fw) + '" y="' + num(-c.y * fh) + '" width="' + num(fw) + '" height="' + num(fh) + '" preserveAspectRatio="none"/></g>' + (el.stroke.on ? '<path d="' + d0 + '" fill="none"' + strokeAttrs(el) + '/>' : '') + '</g>';
        }
      } else {
        const d0 = PF.shapePath(el);
        body = '<path d="' + d0 + '" fill="' + (el.type === 'line' ? 'none' : paint(el.fill, el.w, el.h)) + '"' + strokeAttrs(el) + shadowFilter(el) + '/>';
      }
      return head + body + '</g>';
    };
    let bg = '';
    if (p.bg && d.bg.type !== 'transparent') {
      if (d.bg.type === 'image') {
        const a = PF.assets.get(d.bg.assetId);
        bg = '<rect width="' + d.width + '" height="' + d.height + '" fill="' + (d.bg.color || '#fff') + '"/>';
        if (a) {
          const k = d.bg.fit === 'contain' ? Math.min(d.width / a.w, d.height / a.h) : Math.max(d.width / a.w, d.height / a.h);
          const dw = d.bg.fit === 'stretch' ? d.width : a.w * k, dh = d.bg.fit === 'stretch' ? d.height : a.h * k;
          bg += '<svg x="0" y="0" width="' + d.width + '" height="' + d.height + '" overflow="hidden"><image href="' + a.dataURL + '" x="' + num((d.width - dw) / 2) + '" y="' + num((d.height - dh) / 2) + '" width="' + num(dw) + '" height="' + num(dh) + '" preserveAspectRatio="none"/></svg>';
        }
      } else bg = '<rect width="' + d.width + '" height="' + d.height + '" fill="' + paint(d.bg, d.width, d.height) + '"/>';
    }
    const content = p.els.map(node).join('');
    const clipDef = p.bg ? '<clipPath id="pfc"><rect width="' + d.width + '" height="' + d.height + '"/></clipPath>' : '';
    const W = Math.round(p.w * o.scale), H = Math.round(p.h * o.scale);
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="' + p.x + ' ' + p.y + ' ' + p.w + ' ' + p.h + '">\n<title>' + PF.esc(d.name) + '</title>\n<defs>' + clipDef + defs.join('') + '</defs>\n' + (p.bg ? '<g clip-path="url(#pfc)">' + bg + content + '</g>' : content) + '\n</svg>\n';
  }

  /* ---------- dialog ---------- */
  PF.showExport = function () {
    if (!S.doc) return;
    if (S.editingId) PF.stage.endTextEdit();
    const st = { format: 'png', scope: 'canvas', scale: 1, quality: 0.9, transparent: false, name: PF.slug(S.doc.name) };
    const hasSel = PF.sel.els().some((e) => e.visible);
    if (hasSel) st.scope = 'selection';
    const info = h('div', { class: 'export-info' });
    const nameIn = h('input', { class: 'text-input', value: st.name, 'aria-label': 'File name' });
    nameIn.addEventListener('input', () => { st.name = nameIn.value; }); nameIn.addEventListener('keydown', (e) => e.stopPropagation());
    const groups = h('div', { class: 'export-form' });
    const make = (label, key, opts, extra) => {
      const wrap = h('div', { class: 'seg wide', role: 'group', 'aria-label': label });
      const btns = opts.map((o) => { const b = h('button', { class: 'segbtn', disabled: !!o.disabled, onclick: () => { st[key] = o.value; sync(); } }, o.label); wrap.appendChild(b); return [b, o.value]; });
      const f = h('div', { class: 'field' }, h('label', { class: 'field-label' }, label), wrap, extra || null);
      f.update = () => btns.forEach(([b, v]) => { b.classList.toggle('on', st[key] === v); b.setAttribute('aria-pressed', String(st[key] === v)); });
      return f;
    };
    const qual = h('input', { type: 'range', min: 0.3, max: 1, step: 0.01, value: st.quality, class: 'range', 'aria-label': 'JPEG quality' });
    const qval = h('span', { class: 'rval' }, '90%');
    qual.addEventListener('input', () => { st.quality = parseFloat(qual.value); qval.textContent = Math.round(st.quality * 100) + '%'; });
    const qualRow = h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'JPEG quality'), h('div', { class: 'slider' }, qual, qval));
    const trans = h('input', { type: 'checkbox', id: 'ex-trans' });
    trans.addEventListener('change', () => { st.transparent = trans.checked; sync(); });
    const transRow = h('label', { class: 'check', for: 'ex-trans' }, trans, h('span', null, 'Transparent background (PNG)'));
    const fFormat = make('Format', 'format', [{ label: 'PNG', value: 'png' }, { label: 'JPEG', value: 'jpeg' }, { label: 'SVG', value: 'svg' }]);
    const fScope = make('Export', 'scope', [{ label: 'Entire canvas', value: 'canvas' }, { label: 'Selected layers', value: 'selection', disabled: !hasSel }]);
    const fScale = make('Resolution', 'scale', [{ label: '1×', value: 1 }, { label: '2×', value: 2 }, { label: '3×', value: 3 }, { label: '4×', value: 4 }]);
    groups.append(fFormat, fScope, fScale, qualRow, transRow, h('div', { class: 'field' }, h('label', { class: 'field-label' }, 'File name'), nameIn), info);
    function sync() {
      [fFormat, fScope, fScale].forEach((f) => f.update());
      qualRow.style.display = st.format === 'jpeg' ? '' : 'none';
      transRow.style.display = st.format === 'png' && st.scope === 'canvas' && S.doc.bg.type !== 'transparent' ? '' : 'none';
      fScale.style.opacity = st.format === 'svg' ? 0.55 : 1;
      const p = plan(st.scope), W = p ? Math.round(p.w * st.scale) : 0, H = p ? Math.round(p.h * st.scale) : 0;
      const bad = W > MAX_SIDE || H > MAX_SIDE || W * H > MAX_AREA;
      info.className = 'export-info' + (bad ? ' bad' : '');
      info.innerHTML = '<b>' + W + ' × ' + H + ' px</b>' + (st.format === 'svg' ? ' · vector · fonts are referenced by name, so install them or keep text as PNG for exact looks' : st.format === 'png' ? (st.scope === 'selection' || (st.transparent || S.doc.bg.type === 'transparent') ? ' · transparent edges preserved' : ' · lossless') : ' · white behind transparent areas') + (bad ? '<br>This is too large for the browser — lower the resolution.' : '');
    }
    const go = async (m) => {
      const btn = m.primary; btn.disabled = true; btn.textContent = 'Exporting…';
      try {
        const base = (PF.slug(st.name) || 'design') + (st.scope === 'selection' ? '-selection' : '') + (st.format !== 'svg' && st.scale > 1 ? '@' + st.scale + 'x' : '');
        if (st.format === 'svg') {
          await PF.assets.preload(S.doc);
          PF.download(new Blob([svgFor(st)], { type: 'image/svg+xml' }), base + '.svg');
        } else {
          const c = await renderCanvas(st);
          const blob = await PF.canvasToBlob(c, st.format === 'png' ? 'image/png' : 'image/jpeg', st.quality);
          if (!blob) throw new Error('The browser could not encode the image.');
          PF.download(blob, base + (st.format === 'png' ? '.png' : '.jpg'));
        }
        PF.toast('Exported ' + base + '.' + (st.format === 'jpeg' ? 'jpg' : st.format), 'success');
        m.close();
      } catch (e) { console.error(e); PF.toast(e.message || 'Export failed', 'error'); btn.disabled = false; btn.textContent = 'Export'; }
    };
    const m = ui.modal({ title: 'Export design', body: groups, buttons: [{ label: 'Cancel' }, { label: 'Export', primary: true, onClick: (api) => { go(api); return false; } }] });
    sync();
  };
  PF.exportApi = { svgFor, renderCanvas };
})();
