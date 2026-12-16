// 本地排行榜：IndexedDB 持久化（浏览器本地、离线可用；换浏览器/清网站数据会丢）
const DB_NAME = 'cartoon-snake';
const STORE = 'leaderboard';
const META = 'meta';
const MAX_ENTRIES = 100;
const NICKNAME = 'lastNickname';

export async function lastNickname() {
  const db = await openDb();
  const saved = await toPromise(store(db, META, 'readonly').get(NICKNAME));
  if (typeof saved === 'string') return saved;
  // Older versions kept names only on individual scores.
  const rows = await toPromise(store(db, STORE, 'readonly').getAll());
  return rows.reverse().find(row => row.name?.trim() && row.name !== '未命名')?.name || '';
}

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function store(db, name, mode) {
  return db.transaction(name, mode).objectStore(name);
}

function toPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getScores(mode = 'classic') {
  try {
    const db = await openDb();
    const all = await toPromise(store(db, STORE, 'readonly').getAll());
    return all.filter(e => (e.mode || 'classic') === mode)
      .sort((a, b) => b.score - a.score || a.date - b.date).slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

// 是否能进榜：榜未满或分数超过最后一名
export async function qualifies(score, mode = 'classic') {
  if (score <= 0) return false;
  const top = await getScores(mode);
  return top.length < MAX_ENTRIES || score > top[top.length - 1].score;
}

// 写入并按同模式裁剪到前 100，返回名次（1 起）；entry.id 写回供后续改名
export async function addScore(entry) {
  const db = await openDb();
  entry.id = await toPromise(store(db, STORE, 'readwrite').add(entry));
  const mode = entry.mode || 'classic';
  const top = await getScores(mode);
  const keep = new Set(top.map(e => e.id));
  const all = await toPromise(store(db, STORE, 'readonly').getAll());
  for (const e of all) {
    if ((e.mode || 'classic') === mode && !keep.has(e.id)) {
      await toPromise(store(db, STORE, 'readwrite').delete(e.id));
    }
  }
  return top.findIndex(e => e.date === entry.date && e.score === entry.score) + 1;
}

export async function renameScore(id, name) {
  const db = await openDb();
  const tx = db.transaction([STORE, META], 'readwrite');
  const rw = tx.objectStore(STORE);
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
  const req = rw.get(id);
  req.onsuccess = () => {
    if (!req.result) return tx.abort();
    const nickname = name.trim().slice(0, 10);
    rw.put({ ...req.result, name: nickname || '未命名' });
    if (nickname) tx.objectStore(META).put(nickname, NICKNAME);
  };
  await done;
}
