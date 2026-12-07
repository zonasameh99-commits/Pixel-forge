/* PIXEL FORGE — render.js : draws a document (or part of it) onto any 2D canvas context.
   The same code path serves the editor stage, thumbnails and PNG/JPEG export. */
(function () {
  'use strict';
  const PF = window.PF;
  const R = (PF.render = {});

  /** CanvasGradient or colour string for a fill descriptor, in a w×h local box */
  R.fillStyle = function (ctx, fill, w, h) {
    if (!fill || fill.type === 'none') return 'rgba(0,0,0,0)';
    if (fill.type === 'solid') return fill.color;
    let g;
    if (fill.type === 'radial') {
      g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2 || 1);
    } else {
      const a = PF.rad(fill.angle || 0), dx = Math.sin(a), dy = -Math.cos(a);
      const len = Math.abs(w * dx) + Math.abs(h * dy), cx = w / 2, cy = h / 2;
      g = ctx.createLinearGradient(cx - (dx * len) / 2, cy - (dy * len) / 2, cx + (dx * len) / 2, cy + (dy * len) / 2);
    }
    g.addColorStop(0, fill.color);
    g.addColorStop(1, fill.color2 || fill.color);
    return g;
  };

  function shadowOn(ctx, el, o) {
    const s = el.shadow;
    if (!s || !s.on) return;
    const k = (o && o.scale) || 1;
    ctx.shadowColor = PF.rgba(s.color, s.alpha);
    ctx.shadowBlur = s.blur * k;
    ctx.shadowOffsetX = s.x * k;
    ctx.shadowOffsetY = s.y * k;
  }
  function shadowOff(ctx) { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }

  function strokeSetup(ctx, el) {
    const s = el.stroke, w = s.width;
    ctx.lineWidth = w; ctx.strokeStyle = s.color; ctx.lineJoin = 'round';
    ctx.lineCap = el.type === 'line' || s.dash === 'dotted' ? 'round' : 'butt';
    ctx.setLineDash(s.dash === 'dashed' ? [w * 3, w * 2] : s.dash === 'dotted' ? [0.01, w * 2] : []);
  }

  function drawShape(ctx, el, o) {
    const path = PF.path2d(PF.shapePath(el));
    let used = false;
    if (el.type !== 'line' && el.fill.type !== 'none') {
      shadowOn(ctx, el, o); used = true;
      ctx.fillStyle = R.fillStyle(ctx, el.fill, el.w, el.h);
      ctx.fill(path);
      shadowOff(ctx);
    }
    if (el.stroke.on && el.stroke.width > 0) {
      if (!used) shadowOn(ctx, el, o);
      strokeSetup(ctx, el);
      ctx.stroke(path);
      ctx.setLineDash([]);
      shadowOff(ctx);
    }
  }

  function drawText(ctx, el, o) {
    if (o && o.editingId === el.id) return;
    const L = PF.layoutText(el);
    ctx.font = PF.fontString(el);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const fs = R.fillStyle(ctx, el.fill, el.w, L.h);
    const stroke = el.stroke.on && el.stroke.width > 0;
    const sp = el.spacing || 0;
    let shadowDone = false;
    const pass = (kind) => {
      if (!shadowDone) { shadowOn(ctx, el, o); shadowDone = true; } else shadowOff(ctx);
      if (kind === 'stroke') { ctx.lineWidth = el.stroke.width; ctx.strokeStyle = el.stroke.color; ctx.lineJoin = 'round'; } else ctx.fillStyle = fs;
      L.lines.forEach((ln, i) => {
        const y = (i + 0.5) * L.lh;
        let x = el.align === 'center' ? (el.w - ln.w) / 2 : el.align === 'right' ? el.w - ln.w : 0;
        if (!ln.t) return;
        if (!sp) { kind === 'stroke' ? ctx.strokeText(ln.t, x, y) : ctx.fillText(ln.t, x, y); }
        else for (const ch of ln.t) { kind === 'stroke' ? ctx.strokeText(ch, x, y) : ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + sp; }
        if (kind === 'fill' && el.underline) {
          ctx.fillRect(el.align === 'center' ? (el.w - ln.w) / 2 : el.align === 'right' ? el.w - ln.w : 0, y + el.size * 0.4, ln.w, Math.max(1, el.size / 18));
        }
      });
    };
    if (stroke) pass('stroke');
    pass('fill');
    shadowOff(ctx);
  }

  function drawImage(ctx, el, o) {
    const a = PF.assets.get(el.assetId);
    const path = PF.path2d(PF.shapePath(el));
    if (!a || !a.img) {
      ctx.fillStyle = '#2a2c31'; ctx.fill(path);
      ctx.strokeStyle = '#5b5e68'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.stroke(path); ctx.setLineDash([]);
      ctx.fillStyle = '#8b8e99'; ctx.font = '600 ' + Math.max(12, Math.min(el.w, el.h) / 8) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(el.assetId ? 'Loading image…' : 'Missing image', el.w / 2, el.h / 2);
      return;
    }
    const c = el.crop;
    if (el.shadow.on) {
      shadowOn(ctx, el, o);
      if (el.radius > 0) { ctx.fillStyle = '#000'; ctx.fill(path); }
      else ctx.drawImage(a.img, c.x * a.w, c.y * a.h, c.w * a.w, c.h * a.h, 0, 0, el.w, el.h);
      shadowOff(ctx);
    }
    ctx.save();
    if (el.radius > 0) ctx.clip(path);
    ctx.drawImage(a.img, c.x * a.w, c.y * a.h, c.w * a.w, c.h * a.h, 0, 0, el.w, el.h);
    ctx.restore();
    if (el.stroke.on && el.stroke.width > 0) { strokeSetup(ctx, el); ctx.stroke(path); ctx.setLineDash([]); }
  }

  R.drawElement = function (ctx, el, o) {
    if (!el.visible) return;
    ctx.save();
    ctx.globalAlpha *= el.opacity;
    ctx.translate(el.x + el.w / 2, el.y + el.h / 2);
    if (el.rotation) ctx.rotate(PF.rad(el.rotation));
    if (el.flipX || el.flipY) ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
    ctx.translate(-el.w / 2, -el.h / 2);
    if (el.type === 'text') drawText(ctx, el, o);
    else if (el.type === 'image') drawImage(ctx, el, o);
    else if (el.type === 'group') R.drawElements(ctx, el.children, o);
    else drawShape(ctx, el, o);
    ctx.restore();
  };
  R.drawElements = function (ctx, list, o) { for (let i = 0; i < list.length; i++) R.drawElement(ctx, list[i], o); };

  /** the canvas background (solid / gradient / image) */
  R.drawBg = function (ctx, doc) {
    const b = doc.bg, W = doc.width, H = doc.height;
    if (!b || b.type === 'transparent') return;
    if (b.type === 'image') {
      ctx.fillStyle = b.color || '#ffffff'; ctx.fillRect(0, 0, W, H);
      const a = PF.assets.get(b.assetId);
      if (!a || !a.img) return;
      let dw = W, dh = H, dx = 0, dy = 0;
      if (b.fit !== 'stretch') {
        const k = b.fit === 'contain' ? Math.min(W / a.w, H / a.h) : Math.max(W / a.w, H / a.h);
        dw = a.w * k; dh = a.h * k; dx = (W - dw) / 2; dy = (H - dh) / 2;
      }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      ctx.drawImage(a.img, dx, dy, dw, dh);
      ctx.restore();
      return;
    }
    ctx.fillStyle = R.fillStyle(ctx, b, W, H);
    ctx.fillRect(0, 0, W, H);
  };

  /** draw a whole document into ctx (document units; caller sets the transform) */
  R.renderDoc = function (ctx, doc, o) {
    o = o || {};
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, doc.width, doc.height); ctx.clip();
    if (o.bg !== false) R.drawBg(ctx, doc);
    R.drawElements(ctx, o.only || doc.elements, o);
    ctx.restore();
  };

  /** small preview canvas of a document, used for project cards and template gallery */
  R.thumbnail = function (doc, maxW, maxH) {
    const k = Math.min(maxW / doc.width, maxH / doc.height);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(doc.width * k)); c.height = Math.max(1, Math.round(doc.height * k));
    const ctx = c.getContext('2d');
    if (!doc.bg || doc.bg.type === 'transparent') { ctx.fillStyle = '#d9d9dc'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.scale(k, k);
    R.renderDoc(ctx, doc, { scale: k });
    return c;
  };
})();
