// Manna's own address is scrollmanna.com. It began at vibestudios316.github.io/manna, and a browser keeps likes, saved items
// and the streak for each address apart. This takes them along.
const HOME = 'https://scrollmanna.com/', OLD = 'https://vibestudios316.github.io';
const KEPT = /^manna(-played|-kept|-bible|-mode|-look)?$/;  // not the sign-in at YouVersion: that stays private to the old address

const Move = {
  // Everything as one piece of text: { key: value }, readable in a link or on the clipboard.
  pack(store, most = Infinity) {
    const all = {};
    for (let n = 0; n < store.length; n++) if (KEPT.test(store.key(n))) all[store.key(n)] = store.getItem(store.key(n));
    if (JSON.stringify(all).length > most) for (const k of ['manna-played', 'manna-kept']) delete all[k];  // by far the largest
    let bytes = '';
    for (const b of new TextEncoder().encode(JSON.stringify(all))) bytes += String.fromCharCode(b);
    return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  },
  // Adds a pack to what is here already. False when the text is not a pack.
  unpack(store, text) {
    try {
      const all = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.trim().replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
      const rows = Object.entries(all).filter(([k, v]) => KEPT.test(k) && typeof v === 'string' && !/"\s*javascript:/i.test(v));
      if (!rows.length) return false;
      for (const [k, v] of rows) {
        const [here, new_] = [store.getItem(k), v].map(x => { try { return JSON.parse(x); } catch { return x; } });
        const both = k === 'manna-played' ? Move.played(here || [], new_) : Move.merge(here, new_);
        store.setItem(k, typeof both === 'string' ? both : JSON.stringify(both));
      }
      return true;
    } catch { return false; }
  },
  merge(here, moved) {
    if (here === null || here === undefined) return moved;
    if (Array.isArray(here) && Array.isArray(moved)) return [...new Set([...moved, ...here])];
    if (typeof here === 'object' && moved && typeof moved === 'object') {
      const out = { ...here };
      for (const k of Object.keys(moved)) if (k !== '__proto__') out[k] = Move.merge(here[k], moved[k]);
      return out;
    }
    return typeof here === 'number' && typeof moved === 'number' ? Math.max(here, moved) : moved ?? here;
  },
  played(here, moved) {
    const by = new Map();
    for (const e of [...here, ...moved]) if (e?.item?.id && !(by.get(e.item.id)?.when >= e.when)) by.set(e.item.id, e);
    return [...by.values()].sort((a, b) => b.when - a.when);
  },
  // Whether Manna answers at its own address, over https. Until then nobody is sent there.
  open: () => fetch(HOME + 'manifest.webmanifest').then(r => r.ok ? r.json() : {}).then(m => m.name === 'Manna', () => false),

  start() {
    let store = null;
    try { store = window.localStorage; } catch {}
    const hash = location.hash;
    if (hash.startsWith('#moved=')) {
      const [pack, then] = hash.slice(7).split('&then=');
      let from = '', next = '';
      try { next = decodeURIComponent(then || ''); } catch {}
      history.replaceState(null, '', './' + (next[0] === '#' ? next : ''));
      try { from = new URL(document.referrer).origin; } catch {}
      if (store && from === OLD) Move.unpack(store, pack);  // only from the old address, not from a link anyone could make
      return;
    }
    if (location.protocol === 'http:' && location.host === new URL(HOME).host && HOME.startsWith('https:')) { Move.open().then(yes => yes && location.replace(HOME + hash)); return; }
    if (location.origin !== OLD) return;
    // The saved app stays where it is and keeps working, see sw.js. A browser goes on to the new address.
    const saved = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;
    Move.open().then(yes => {
      Move.ready = yes;
      if (!yes || saved) return;
      let done = !store;
      try { done ||= !!store.getItem('manna-moved'); store?.setItem('manna-moved', 'yes'); } catch {}
      location.replace(HOME + (done ? hash : `#moved=${Move.pack(store, 3e5)}${hash && `&then=${encodeURIComponent(hash)}`}`));
    });
  },
};
if (typeof module !== 'undefined') module.exports = { Move }; else Move.start();
