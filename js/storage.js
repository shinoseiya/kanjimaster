const databaseName = "story-kanji:" + new URL("../", import.meta.url).pathname;
const requestResult = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export async function openRecords() {
  const request = indexedDB.open(databaseName, 1);
  request.onupgradeneeded = () => request.result.createObjectStore("events", { keyPath: "id" });
  const db = await requestResult(request);
  db.onversionchange = () => db.close();

  function write(callback) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("events", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      callback(transaction.objectStore("events"));
    });
  }

  return {
    all: () => requestResult(db.transaction("events").objectStore("events").getAll()),
    save: event => write(store => store.put(event)),
    replace: events => write(store => {
      store.clear();
      events.forEach(event => store.put(event));
    }),
  };
}

export function decodeBackup(data) {
  if (data?.version !== 1 || !Array.isArray(data.events)) throw new Error("このファイルは学習記録の形式と異なります。");
  const ids = new Set();
  const events = data.events.map(e => {
    const invalid = !e || typeof e.id !== "string" || !/^[\w-]{1,128}$/.test(e.id) ||
      ids.has(e.id) || !Number.isSafeInteger(e.at) || e.at < 0 || e.at > 8640000000000000;
    if (invalid) throw new Error("学習記録に不正なIDまたは日時があります。");
    ids.add(e.id);
    if (e.type === "attempt" && typeof e.questionId === "string" && /^K\d{6,}$/.test(e.questionId) &&
        [0, 1, 2].includes(e.hint) && [null, ["A", "B", "C"][e.hint], "D"].includes(e.result)) {
      return { id: e.id, type: e.type, at: e.at, questionId: e.questionId, hint: e.hint, result: e.result };
    }
    if (e.type === "session" && Number.isSafeInteger(e.duration) && e.duration >= 0 &&
        Number.isSafeInteger(e.count) && e.count > 0 && Number.isSafeInteger(e.correct) &&
        e.correct >= 0 && e.correct <= e.count) {
      return { id: e.id, type: e.type, at: e.at, duration: e.duration, count: e.count, correct: e.correct };
    }
    throw new Error("学習記録に不正な項目があります。");
  });
  return events;
}

