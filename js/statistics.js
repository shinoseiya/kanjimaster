export function summarize(events) {
  const records = new Map();
  const sessions = [];
  const totals = { A: 0, B: 0, C: 0, D: 0 };
  let duration = 0;

  for (const event of [...events].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))) {
    if (event.type === "session") {
      sessions.push(event);
      duration += event.duration;
      continue;
    }
    if (!records.has(event.questionId)) {
      records.set(event.questionId, { shown: 0, A: 0, B: 0, C: 0, D: 0, hinted: 0,
        lastAt: 0, lastResult: null, streak: 0 });
    }
    const record = records.get(event.questionId);
    record.shown++;
    record.lastAt = event.at;
    if (event.hint) record.hinted++;
    if (event.result) {
      record.lastResult = event.result;
      record[event.result]++;
      totals[event.result]++;
      record.streak = event.result === "D" ? 0 : record.streak + 1;
    }
  }
  return { records, totals, duration, sessions: sessions.reverse() };
}

export const percent = (part, total) => total ? Math.round(part / total * 100) + "％" : "—";
export function timeLabel(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return (minutes ? minutes + "分 " : "") + (seconds % 60) + "秒";
}

