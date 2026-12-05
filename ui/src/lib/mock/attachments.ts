/**
 * DEMO MODE: original files (screenshot or recording) that members chose to share with a report,
 * kept in this browser's IndexedDB so the staff portal can show them. Nothing leaves the browser.
 */
export type AttachmentKind = "screenshot" | "recording";

export interface StoredAttachment {
  kind: AttachmentKind;
  blob: Blob;
  name: string;
}

const DB = "vigiloop-demo-files";
const STORE = "attachments";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export const putAttachment = (reportId: string, a: StoredAttachment) => run("readwrite", (s) => s.put(a, reportId));
export const getAttachment = (reportId: string) => run<StoredAttachment | undefined>("readonly", (s) => s.get(reportId));
export const clearAttachments = () => run("readwrite", (s) => s.clear());
