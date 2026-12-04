export type StoredAssistantAttachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  dataUrl: string;
  text?: string;
  preparationMs?: number;
};

type StoredRecord = { key: string; accountId: string; messageId: string; files: StoredAssistantAttachment[] };

const DB_NAME = "homa-assistant-private-attachments";
const STORE_NAME = "messages";
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("indexeddb_unavailable")); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("indexeddb_open_failed"));
  });
}

export async function saveAssistantAttachments(accountId: string, messageId: string, files: StoredAssistantAttachment[]): Promise<void> {
  if (!accountId || !messageId || !files.length) return;
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ key: accountId + ":" + messageId, accountId, messageId, files } satisfies StoredRecord);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("indexeddb_write_failed"));
      tx.onabort = () => reject(tx.error || new Error("indexeddb_write_aborted"));
    });
  } finally { db.close(); }
}

export async function loadAssistantAttachments(accountId: string): Promise<Record<string, StoredAssistantAttachment[]>> {
  if (!accountId) return {};
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => {
        const records = (request.result as StoredRecord[]).filter(record => record.accountId === accountId);
        resolve(Object.fromEntries(records.map(record => [record.messageId, record.files])));
      };
      request.onerror = () => reject(request.error || new Error("indexeddb_read_failed"));
    });
  } finally { db.close(); }
}

export async function deleteAssistantAttachments(accountId: string, messageId: string): Promise<void> {
  if (!accountId || !messageId) return;
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(accountId + ":" + messageId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("indexeddb_delete_failed"));
    });
  } finally { db.close(); }
}
