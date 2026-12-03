/*
 * recordLight.js — a stored answer as the panel's lists hold it: everything
 * but the answer text and the model's reasoning, which Analyze fetches whole
 * when an answer is opened ("get-record").
 *
 * Shared by the background's "get-records" and the panel's own read of the
 * database (1.0.8): the panel opening Campaigns waited 2.5 s for 64 MB of
 * answers to come through a message, and every other request (the campaign
 * list among them) queued behind it.
 */
export function toLight(r) {
  const { answerText, platformSpecific, ...rest } = r;
  const ps = platformSpecific || {};
  const { reasoning, ...psLight } = ps;
  return { ...rest, platformSpecific: psLight, hasAnswerText: !!(answerText && answerText.length) };
}

/**
 * Every stored answer, newest first, read straight from IndexedDB in an
 * extension page. Null when the database isn't there yet or can't be read,
 * so the caller asks the background instead. Opened without a version, so it
 * never upgrades or creates anything: the background owns the schema.
 */
export async function readRecordsLocal(dbName = "lcfc") {
  try {
    if (typeof indexedDB === "undefined") return null;
    if (indexedDB.databases) {
      const list = await indexedDB.databases();
      if (!list.some((d) => d.name === dbName)) return null;
    }
    const dbh = await new Promise((res, rej) => {
      const q = indexedDB.open(dbName);
      q.onupgradeneeded = () => { try { q.transaction.abort(); } catch (_) { /* nothing to undo */ } };
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
      q.onblocked = () => rej(new Error("blocked"));
    });
    try {
      if (!dbh.objectStoreNames.contains("derived")) return null;
      const all = await new Promise((res, rej) => {
        const q = dbh.transaction("derived", "readonly").objectStore("derived").getAll();
        q.onsuccess = () => res(q.result || []);
        q.onerror = () => rej(q.error);
      });
      all.sort((a, b) => (b.capturedAt || 0) - (a.capturedAt || 0));
      return all.map(toLight);
    } finally {
      dbh.close();
    }
  } catch (_) {
    return null;
  }
}
