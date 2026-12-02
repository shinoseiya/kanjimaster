import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { grades, validateQuestions, selectQuestions, resultFor } from "../js/quiz.js";
import { summarize, percent } from "../js/statistics.js";
import { decodeBackup } from "../js/storage.js";

const read = async name => JSON.parse(await readFile(new URL("../data/" + name + ".json", import.meta.url)));
const [table, ...groups] = await Promise.all([read("kanji-grades"), ...grades.map(g => read("grade" + g))]);
const bank = validateQuestions(groups, table);
const [a, b, c, d, e] = bank;
const attempt = (q, id, hint, result, at = 1) =>
  ({ id, type: "attempt", questionId: q.id, at, hint, result });

test("6学年30問と問題追加", () => {
  assert.equal(bank.length, 30);
  assert.deepEqual(groups.map(group => group.length), [5, 5, 5, 5, 5, 5]);
  assert.equal(validateQuestions([[...groups[0], { ...a, id: "K123456" }], ...groups.slice(1)], table).length, 31);
  assert.equal(a.sentenceBefore + a.question + a.sentenceAfter, "小さなまどから、しろいうさぎが顔を出した。");
});

test("ID重複・欠落・不正学年・範囲外の漢字を拒否", () => {
  for (const [item, error] of [
    [a, /重複/],
    [{ ...a, id: "K123456", reading: undefined }, /必須項目/],
    [{ ...a, id: "K123456", grade: 2 }, /学年/],
    [{ ...a, id: "K123456", answer: "離す", kanji: ["離"] }, /学年/],
  ]) assert.throws(() => validateQuestions([[...groups[0], item], ...groups.slice(1)], table), error);
});

test("学年と上限・未出題・苦手順・間違いとヒント履歴・直前問題の回避", () => {
  const { records } = summarize([attempt(a,"1",0,"A"), attempt(b,"2",1,"B"),
    attempt(c,"3",2,"C"), attempt(d,"4",0,"D")]);
  const select = (mode, previous) => selectQuestions(bank, records, { grades: [1], count: 50, mode }, previous, () => 0.5);
  assert.deepEqual(select("weak"), [d, c, b, e, a]);
  assert.equal(select("unseen")[0], e);
  assert.deepEqual(select("wrong"), [d]);
  assert.deepEqual(select("hinted"), [b, c]);
  assert.equal(select("random", new Set([a.id]))[0], b);
  assert.equal(new Set(select("random").map(q => q.id)).size, 5);
});

test("判定訂正・離脱・連続正解・バックアップ往復", () => {
  const events = new Map();
  const event = attempt(a, "1", 2, resultFor(false, 2));
  events.set(event.id, event);
  events.set(event.id, { ...event, result: resultFor(true, 2) });
  events.set("2", attempt(a, "2", 0, "A", 2));
  events.set("3", attempt(a, "3", 1, null, 3));
  const list = [...events.values()];
  const { records, totals } = summarize(decodeBackup(JSON.parse(JSON.stringify({ version: 1, events: list }))));
  assert.deepEqual(totals, { A: 1, B: 0, C: 1, D: 0 });
  assert.deepEqual(records.get(a.id), { shown: 3, A: 1, B: 0, C: 1, D: 0, hinted: 2,
    lastAt: 3, lastResult: "A", streak: 2 });
  assert.equal(percent(totals.A, 2), "50％");
  assert.throws(() => decodeBackup({ version: 1, events: [...list, list[0]] }), /ID/);
});

