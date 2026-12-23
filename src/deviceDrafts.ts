export const DRAFT_LIFETIME = 14 * 24 * 60 * 60 * 1000;
type Draft<T> = { key: string; savedAt: number; value: T };
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("gpop-device-drafts", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("drafts", { keyPath: "key" });
    request.onerror = () => {
      connection = undefined;
      reject(request.error);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
  }));
}
export function draftIsCurrent(savedAt: number, now = Date.now()) {
  return (
    Number.isFinite(savedAt) &&
    savedAt <= now + 60000 &&
    now - savedAt < DRAFT_LIFETIME
  );
}
export async function readDraft<T>(key: string): Promise<Draft<T> | null> {
  const db = await database();
  const result = await new Promise<Draft<T> | undefined>((resolve, reject) => {
    const request = db.transaction("drafts").objectStore("drafts").get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (!result) return null;
  if (!draftIsCurrent(result.savedAt)) {
    await removeDraft(key);
    return null;
  }
  return result;
}
export async function writeDraft<T>(key: string, value: T) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("drafts", "readwrite");
    const store = transaction.objectStore("drafts");
    store.put({ key, value, savedAt: Date.now() });
    // Expired drafts are cleaned without sending anything to the server.
    const cursor = store.openCursor();
    cursor.onsuccess = () => {
      const item = cursor.result;
      if (!item) return;
      if (!draftIsCurrent(item.value.savedAt)) item.delete();
      item.continue();
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
export async function removeDraft(key: string) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("drafts", "readwrite");
    transaction.objectStore("drafts").delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}
