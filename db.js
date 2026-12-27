/* On-phone storage (IndexedDB). Nothing here ever leaves the phone by itself. */
(function () {
  "use strict";
  const STORES = ["logs", "foods", "saved", "pots", "photos", "settings"];
  let db;
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open("nourish", 1);
    r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s, { keyPath: "id" }));
    r.onsuccess = () => { db = r.result; ok(); }; r.onerror = () => no(r.error);
  });
  const run = (stores, mode, fn) => new Promise((ok, no) => {
    const t = db.transaction(stores, mode); let out; const r = fn(t); if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error || new Error("Couldn't save"));
  });
  window.DB = {
    STORES, open,
    all: (s) => run([s], "readonly", (t) => t.objectStore(s).getAll()),
    get: (s, id) => run([s], "readonly", (t) => t.objectStore(s).get(id)),
    put: (s, v) => run([s], "readwrite", (t) => t.objectStore(s).put(v)),
    del: (s, id) => run([s], "readwrite", (t) => t.objectStore(s).delete(id)),
    /* several changes that must all happen, or none */
    batch: (ops) => run([...new Set(ops.map((o) => o[1]))], "readwrite", (t) => { ops.forEach(([a, s, v]) => (a === "put" ? t.objectStore(s).put(v) : t.objectStore(s).delete(v))); }),
    replaceAll: (data) => run(STORES, "readwrite", (t) => { STORES.forEach((s) => { const o = t.objectStore(s); o.clear(); (data[s] || []).forEach((v) => o.put(v)); }); }),
  };
})();
