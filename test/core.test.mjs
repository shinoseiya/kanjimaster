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

test("CSV由来の6学年5,000問と問題追加", () => {
  assert.equal(bank.length, 5000);
  assert.deepEqual(groups.map(group => group.length), [360, 655, 789, 970, 980, 1246]);
  assert.equal(validateQuestions([[...groups[0], { ...a, id: "K123456" }], ...groups.slice(1)], table).length, bank.length + 1);
  assert.equal(a.sentenceBefore + a.question + a.sentenceAfter, "村の向こうには、大きなやまがそびえていた。");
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
  const select = (mode, previous) => selectQuestions([a, b, c, d, e, groups[1][0]], records, { grades: [1], count: 50, mode }, previous, () => 0.5);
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


test("社会はCSVの学年で出題し、配当表外の漢字も使える", () => {
  const socialByGrade = groups.map(group => group.filter(q => q.category === "社会"));
  assert.deepEqual(socialByGrade.map(group => group.length), [0, 0, 0, 141, 120, 273]);
  const social = socialByGrade.flat().find(q => q.kanji.some(char => !table.join("").includes(char)));
  assert.ok(social);
  assert.ok(selectQuestions([social], new Map(), { grades: [social.grade], count: 10, mode: "random" }).includes(social));
  assert.deepEqual(selectQuestions([social], new Map(), { grades: [1], count: 10, mode: "random" }), []);
  const incorrect = groups.map((group, i) => i + 1 === social.grade
    ? group.map(q => q.id === social.id ? { ...q, sourceGrade: 1 } : q)
    : group);
  assert.throws(() => validateQuestions(incorrect, table), /学年/);
});
