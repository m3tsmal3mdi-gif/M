/* Google sign-in and the Firestore store, exposed to the app as window.MasaaCloud.
   The app only ever sends encrypted blobs here; see the sync section of index.html. */
import { initializeApp } from 'firebase/app';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, getDocFromServer, setDoc, collection, onSnapshot, writeBatch
} from 'firebase/firestore';

let auth, db;

window.MasaaCloud = {
  init(cfg) {
    const host = location.hostname;
    // Signing in on the app's own domain keeps the sign-in working in an installed app.
    const authDomain = /\.(web\.app|firebaseapp\.com)$/.test(host) ? host : cfg.authDomain;
    const app = initializeApp(Object.assign({}, cfg, { authDomain }));
    auth = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver
    });
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    getRedirectResult(auth).catch(() => {});
  },
  onUser(cb) {
    return onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email || '', name: u.displayName || '' } : null));
  },
  async signIn() {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, p);
    } catch (e) {
      const code = (e && e.code) || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') throw e;
      await signInWithRedirect(auth, p);
    }
  },
  signOut() { return signOut(auth); },
  async getMeta(uid) {
    const s = await getDoc(doc(db, 'users', uid, 'meta', 'key'));
    return s.exists() ? s.data() : null;
  },
  /* asks the server itself, so it fails with a reason (offline, no database, rules) instead of waiting */
  check(uid) { return getDocFromServer(doc(db, 'users', uid, 'meta', 'key')).then(() => true); },
  setMeta(uid, m) { return setDoc(doc(db, 'users', uid, 'meta', 'key'), m); },
  /* docs: [{id, data}] — written in batches */
  async write(uid, docs) {
    for (let i = 0; i < docs.length; i += 400) {
      const b = writeBatch(db);
      docs.slice(i, i + 400).forEach(d => b.set(doc(db, 'users', uid, 'items', d.id), d.data));
      await b.commit();
    }
  },
  /* cb(changes [{id, data}], {fromCache}) for every change, including the first full load */
  listen(uid, cb, onErr) {
    // Metadata changes are needed: when the saved copy on the device already matches the server, the only
    // event after the first (cached) one is fromCache turning false, and the app waits for it to show «متزامن».
    return onSnapshot(collection(db, 'users', uid, 'items'), { includeMetadataChanges: true }, snap => {
      const ch = snap.docChanges().filter(c => c.type !== 'removed').map(c => ({ id: c.doc.id, data: c.doc.data() }));
      cb(ch, { fromCache: snap.metadata.fromCache });
    }, onErr);
  }
};

if (typeof window.onMasaaCloud === 'function') window.onMasaaCloud();
