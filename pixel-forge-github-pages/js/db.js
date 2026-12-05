/* PIXEL FORGE — db.js : IndexedDB persistence (projects, assets, library) with in-memory fallback */
(function () {
  'use strict';
  const PF = window.PF;
  const DB_NAME = 'pixelforge', DB_VER = 1, STORES = ['projects', 'assets', 'library'];
  let idb = null;
  const mem = { projects: new Map(), assets: new Map(), library: new Map() };

  const db = (PF.db = { mode: 'memory' });

  db.open = function () {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(db);
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VER); } catch (e) { return resolve(db); }
      req.onupgradeneeded = () => {
        const d = req.result;
        STORES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); });
      };
      req.onsuccess = () => { idb = req.result; db.mode = 'idb'; resolve(db); };
      req.onerror = () => resolve(db);
      req.onblocked = () => resolve(db);
    });
  };

  function tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = idb.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      const r = fn(s);
      if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Transaction aborted'));
    });
  }
  db.put = (store, obj) => (idb ? tx(store, 'readwrite', (s) => s.put(obj)) : (mem[store].set(obj.id, obj), Promise.resolve()));
  db.get = (store, id) => (idb ? tx(store, 'readonly', (s) => s.get(id)) : Promise.resolve(mem[store].get(id)));
  db.all = (store) => (idb ? tx(store, 'readonly', (s) => s.getAll()).then((r) => r || []) : Promise.resolve(Array.from(mem[store].values())));
  db.del = (store, id) => (idb ? tx(store, 'readwrite', (s) => s.delete(id)) : (mem[store].delete(id), Promise.resolve()));

  /* ======================= Image assets ======================= */
  const cache = new Map(); // id -> {id,name,dataURL,w,h,img}
  const pending = new Set();
  const A = (PF.assets = {});
  const MAX_SIDE = 4096;

  A.get = function (id) {
    if (!id) return null;
    const a = cache.get(id);
    if (a) return a;
    A.ensure(id);
    return null;
  };
  /** async-load an asset from the DB into the cache and request a redraw */
  A.ensure = function (id) {
    if (!id || cache.has(id) || pending.has(id)) return Promise.resolve(cache.get(id));
    pending.add(id);
    return db.get('assets', id).then((rec) => rec ? hydrate(rec) : null).then((a) => { pending.delete(id); if (a) PF.bus.emit('render'); return a; }).catch(() => { pending.delete(id); });
  };
  function hydrate(rec) {
    return PF.loadImage(rec.dataURL).then((img) => {
      const a = { id: rec.id, name: rec.name, dataURL: rec.dataURL, w: rec.w || img.naturalWidth || 512, h: rec.h || img.naturalHeight || 512, img };
      cache.set(rec.id, a);
      return a;
    });
  }
  /** store a data URL as a new asset */
  A.add = async function (dataURL, name) {
    const img = await PF.loadImage(dataURL);
    const w = img.naturalWidth || 512, h = img.naturalHeight || 512;
    const rec = { id: PF.uid('a'), name: name || 'Image', dataURL, w, h, createdAt: Date.now() };
    cache.set(rec.id, { id: rec.id, name: rec.name, dataURL, w, h, img });
    await db.put('assets', rec);
    PF.bus.emit('assets');
    return cache.get(rec.id);
  };
  A.fromFile = async function (file) {
    if (!/^image\//.test(file.type)) throw new Error('"' + file.name + '" is not an image file.');
    let url = await PF.readDataURL(file);
    if (file.type !== 'image/svg+xml' && file.type !== 'image/gif') {
      const img = await PF.loadImage(url);
      const m = Math.max(img.naturalWidth, img.naturalHeight);
      if (m > MAX_SIDE) {
        const k = MAX_SIDE / m, c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        url = c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92);
      }
    }
    return A.add(url, file.name.replace(/\.[^.]+$/, ''));
  };
  A.list = () => db.all('assets').then((r) => r.sort((a, b) => b.createdAt - a.createdAt));
  A.remove = async function (id) { await db.del('assets', id); cache.delete(id); PF.bus.emit('assets'); PF.bus.emit('render'); };

  /** collect every asset id referenced by a document (elements, groups, background) */
  A.idsIn = function (doc) {
    const ids = new Set();
    (function walk(list) { list.forEach((e) => { if (e.assetId) ids.add(e.assetId); if (e.children) walk(e.children); }); })(doc.elements);
    if (doc.bg && doc.bg.assetId) ids.add(doc.bg.assetId);
    return Array.from(ids);
  };
  A.preload = (doc) => Promise.all(A.idsIn(doc).map((id) => A.ensure(id)));
  /** {id:{name,dataURL}} for project export */
  A.bundle = async function (doc) {
    const out = {};
    for (const id of A.idsIn(doc)) {
      await A.ensure(id);
      const a = cache.get(id);
      if (a) out[id] = { name: a.name, dataURL: a.dataURL, w: a.w, h: a.h };
    }
    return out;
  };
  /** restore assets from an imported project file */
  A.importBundle = async function (bundle) {
    for (const id in bundle || {}) {
      const b = bundle[id];
      if (cache.has(id) || !b || !b.dataURL) continue;
      const existing = await db.get('assets', id).catch(() => null);
      if (existing) continue;
      const rec = { id, name: b.name || 'Image', dataURL: b.dataURL, w: b.w, h: b.h, createdAt: Date.now() };
      await db.put('assets', rec);
      await hydrate(rec).catch(() => {});
    }
    PF.bus.emit('assets');
  };
})();
