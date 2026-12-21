/**
 * Offline de leitura sem ressuscitar service worker de app-shell
 * (o sw.js atual é kill switch de propósito): snapshot do conteúdo
 * da apostila em IndexedDB, por usuário+apostila. Progresso continua
 * nos upserts existentes e no espelho localStorage; ao voltar a
 * conexão, o leitor sincroniza normalmente.
 */
export interface OfflineApostilaSnapshot {
  key: string;
  apostilaId: string;
  title: string;
  savedAt: string;
  /** JSON da árvore + conteúdos já carregados, como o leitor montou. */
  payload: string;
}

const DB_NAME = "decode-academy-offline";
const STORE = "apostilas";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveApostilaOffline(
  userId: string,
  apostilaId: string,
  title: string,
  payload: string,
): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({
        key: `${userId}:${apostilaId}`,
        apostilaId,
        title,
        savedAt: new Date().toISOString(),
        payload,
      } satisfies OfflineApostilaSnapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadApostilaOffline(
  userId: string,
  apostilaId: string,
): Promise<OfflineApostilaSnapshot | null> {
  try {
    const db = await openDb();
    const result = await new Promise<OfflineApostilaSnapshot | null>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(`${userId}:${apostilaId}`);
      req.onsuccess = () => resolve((req.result as OfflineApostilaSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function listOfflineApostilas(userId: string): Promise<OfflineApostilaSnapshot[]> {
  try {
    const db = await openDb();
    const result = await new Promise<OfflineApostilaSnapshot[]>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
      req.onsuccess = () => resolve(
        ((req.result as OfflineApostilaSnapshot[]) || [])
          .filter((snapshot) => snapshot.key.startsWith(`${userId}:`)),
      );
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return [];
  }
}
