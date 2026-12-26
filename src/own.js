// Your own recordings, kept in this browser only (IndexedDB). Nothing is uploaded.
const open = () => new Promise((ok, no) => {
  const q = indexedDB.open('microbus-voices', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('clips');
  q.onsuccess = () => ok(q.result);
  q.onerror = () => no(q.error);
});
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction('clips', mode);
    const q = fn(t.objectStore('clips'));
    t.oncomplete = () => { ok(q.result); db.close(); };
    t.onerror = () => { no(t.error); db.close(); };
  });
};
export const save = (key, blob) => run('readwrite', (s) => s.put(blob, key));
export const remove = (key) => run('readwrite', (s) => s.delete(key));
export async function all() {
  try {
    const [keys, blobs] = await Promise.all([run('readonly', (s) => s.getAllKeys()), run('readonly', (s) => s.getAll())]);
    return Object.fromEntries(keys.map((k, i) => [k, blobs[i]]));
  } catch { return {}; } // private windows may refuse
}

/** Starts the microphone. Returns stop(), which resolves to the recording. */
export async function record() {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  const parts = [];
  const rec = new MediaRecorder(mic);
  rec.ondataavailable = (e) => parts.push(e.data);
  const done = new Promise((ok) => { rec.onstop = () => { mic.getTracks().forEach((t) => t.stop()); ok(new Blob(parts, { type: rec.mimeType })); }; });
  rec.start();
  const limit = setTimeout(() => rec.state === 'recording' && rec.stop(), 4000);
  return { done, stop() { clearTimeout(limit); if (rec.state === 'recording') rec.stop(); return done; } };
}
