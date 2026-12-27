// Everything the app keeps lives in this device's IndexedDB: the roster in
// 'shifts' and the device's own settings (who you are, picked colleagues) in
// 'settings'. Nothing here is ever sent anywhere.

const DB_NAME = 'shifts';
const VERSION = 1;

let dbPromise;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('shifts', { keyPath: 'id' });
      db.createObjectStore('settings');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(storeName, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const req = work(store);
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const loadShifts = () => run('shifts', 'readonly', (s) => s.getAll());

/** Swaps the whole roster in one transaction, so a failed save leaves the old one. */
export const saveAllShifts = (shifts) =>
  run('shifts', 'readwrite', (s) => {
    s.clear();
    for (const shift of shifts) s.put(shift);
  });

export const putShift = (shift) => run('shifts', 'readwrite', (s) => s.put(shift));
export const deleteShift = (id) => run('shifts', 'readwrite', (s) => s.delete(id));

export const getSetting = (key) => run('settings', 'readonly', (s) => s.get(key));
export const setSetting = (key, value) => run('settings', 'readwrite', (s) => s.put(value, key));

export async function eraseEverything() {
  await run('shifts', 'readwrite', (s) => s.clear());
  await run('settings', 'readwrite', (s) => s.clear());
}
