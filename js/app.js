import { grades, modes, loadQuestions, selectQuestions, resultFor } from "./quiz.js";
import { openRecords, decodeBackup } from "./storage.js";
import { summarize, percent, timeLabel } from "./statistics.js";
import { renderHint } from "./hint.js";
import { createPad } from "./handwriting.js";

const $ = id => document.getElementById(id);
const screens = ["home", "quiz", "result", "stats"];
const pad = createPad($("cells"), $("undo"), $("clear"));
const allGrades = new Set(grades);
const preferenceKey = "story-kanji-settings:" + new URL("../", import.meta.url).pathname;
let selected = new Set(grades);
let bank = [];
let db;
let view = "home";
let busy = false;
let stats = summarize([]);
let session;
let historyLimit = 20;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function notice(message = "") {
  $("notice").hidden = !message;
  $("notice").textContent = message;
}

function show(name) {
  view = name;
  notice();
  for (const screen of screens) $(screen).hidden = screen !== name;
  $("stats-link").hidden = name === "quiz";
  window.scrollTo(0, 0);
  $(name).querySelector("h1").focus({ preventScroll: true });
}

async function action(work) {
  if (busy) return;
  busy = true;
  notice();
  try { await work(); }
  catch (error) { notice("処理できませんでした。\n" + error.message); }
  finally { busy = false; }
}

async function refresh() {
  stats = summarize(await db.all());
}

function settings() {
  return { grades: [...selected], count: Number($("count").value), mode: $("mode").value,
    handwriting: $("handwriting").checked, theme: $("theme").value };
}

function candidates(config, previous) {
  return selectQuestions(bank, stats.records, config, previous);
}

function renderSettings() {
  for (const button of $("grades").children) {
    const grade = Number(button.dataset.grade);
    button.setAttribute("aria-pressed", String(grade ? selected.has(grade) : selected.size === 6));
  }
  const config = settings();
  document.documentElement.dataset.theme = config.theme;
  const count = db ? candidates(config).length : 0;
  if (db) $("availability").textContent = count ? `${count}問 出題します` :
    selected.size ? "この条件に合う問題はありません。" : "学年を選んでください。";
  $("start").disabled = !count;
}

for (const grade of [0, ...grades]) {
  const button = element("button", grade ? grade + "年生" : "全学年");
  button.dataset.grade = grade;
  button.type = "button";
  button.onclick = () => {
    if (!grade) selected = new Set(allGrades);
    else if (selected.has(grade)) selected.delete(grade);
    else selected.add(grade);
    saveSettings();
  };
  $("grades").append(button);
}
for (const [value, label] of Object.entries(modes)) $("mode").add(new Option(label, value));

function saveSettings() {
  renderSettings();
  try { localStorage.setItem(preferenceKey, JSON.stringify(settings())); } catch { /* Preferences are optional. */ }
}
try {
  const saved = JSON.parse(localStorage.getItem(preferenceKey));
  if (saved) {
    if (Array.isArray(saved.grades)) selected = new Set(saved.grades.filter(g => allGrades.has(g)));
    for (const id of ["count", "mode", "theme"]) {
      if ([...$(id).options].some(option => option.value === String(saved[id]))) $(id).value = saved[id];
    }
    if (typeof saved.handwriting === "boolean") $("handwriting").checked = saved.handwriting;
  }
} catch { /* Use initial preferences. */ }
$("settings").onchange = saveSettings;
renderSettings();

function sentence(q, solved) {
  const target = element(solved ? "strong" : "span", solved ? q.answer : q.question, solved ? "" : "target");
  return [q.sentenceBefore, target, q.sentenceAfter];
}

async function start(questions, config, originalIds) {
  if (!questions.length) { notice("この条件に合う問題はありません。"); return; }
  const prepared = {
    questions, config, originalIds: originalIds ?? new Set(questions.map(q => q.id)),
    index: 0, attempt: null, completed: [], started: performance.now(),
  };
  prepared.attempt = await openAttempt(questions[0]);
  session = prepared;
  show("quiz");
  renderQuestion();
}

async function openAttempt(q) {
  const attempt = { id: crypto.randomUUID(), type: "attempt", questionId: q.id,
    at: Date.now(), hint: 0, result: null };
  await db.save(attempt);
  return attempt;
}

function renderQuestion() {
  const { questions, index, config } = session;
  const q = questions[index];
  $("question-number").textContent = `${index + 1}問目 / 全${questions.length}問`;
  $("category").textContent = `${q.grade}年生 · ${q.category}`;
  $("progress").max = questions.length;
  $("progress").value = index + 1;
  $("sentence").replaceChildren(...sentence(q, false));
  $("answer").replaceChildren();
  $("hint-output").replaceChildren();
  $("hint-output").hidden = true;
  $("pad").hidden = !config.handwriting;
  pad.reset(config.handwriting ? [...q.answer].length : 0);
  renderJudgement();
  scrollTo(0, 0);
  $("question-number").focus({ preventScroll: true });
}

function renderJudgement() {
  const { result, hint } = session.attempt;
  $("hint").hidden = Boolean(result) || hint === 2;
  $("hint").textContent = hint === 0 ? "第1ヒントを見る" : "第2ヒントを見る";
  $("instruction").hidden = $("sentence").hidden = Boolean(result);
  $("answer").hidden = !result;
  $("judge-note").hidden = !result;
  $("next").hidden = !result;
  $("yes").setAttribute("aria-pressed", String(Boolean(result && result !== "D")));
  $("no").setAttribute("aria-pressed", String(result === "D"));
  if (result) {
    $("hint-output").hidden = true;
    $("judge-note").textContent = "書いた字と正解を見くらべよう。○と×は押し直せます。";
    $("next").textContent = session.index + 1 === session.questions.length ? "学習結果を見る" : "次の問題";
  }
}

async function updateAttempt(changes) {
  const updated = { ...session.attempt, ...changes };
  await db.save(updated);
  session.attempt = updated;
}

$("hint").onclick = () => action(async () => {
  const q = session.questions[session.index];
  const hint = session.attempt.hint + 1;
  if (hint > 2 || session.attempt.result) return;
  await updateAttempt({ hint });
  renderHint($("hint-output"), q.answer, hint === 1 ? "topThird" : "topHalf");
  $("hint-output").hidden = false;
  renderJudgement();
  if (hint === 2) $("hint-output").scrollIntoView({ block: "nearest" });
});
function judge(correct) {
  return action(async () => {
    const wasAnswered = Boolean(session.attempt.result);
    const q = session.questions[session.index];
    await updateAttempt({ result: resultFor(correct, session.attempt.hint) });
    const line = element("p", "", "sentence");
    line.replaceChildren(...sentence(q, true));
    const answer = [element("p", "正解の文"), line];
    if (q.alternativeAnswers.length) answer.push(element("p", "別の書き方　" + q.alternativeAnswers.join("、")));
    $("answer").replaceChildren(...answer);
    renderJudgement();
    if (!wasAnswered) $("answer").scrollIntoView({ block: "nearest" });
  });
}
$("yes").onclick = () => judge(true);
$("no").onclick = () => judge(false);

function currentResult() {
  return { ...session.attempt, q: session.questions[session.index] };
}

async function finish(results) {
  const duration = Math.round(performance.now() - session.started);
  if (results.length) {
    session.historyId ??= crypto.randomUUID();
    await db.save({ id: session.historyId, type: "session", at: Date.now(), duration,
      count: results.length, correct: results.filter(item => item.result !== "D").length });
  }
  await refresh();
  if (!results.length) { home(); return; }
  session.completed = results;
  renderResult(results, duration);
  show("result");
}

$("next").onclick = () => action(async () => {
  if (!session.attempt.result) return;
  const results = [...session.completed, currentResult()];
  if (session.index + 1 === session.questions.length) { await finish(results); return; }
  const attempt = await openAttempt(session.questions[session.index + 1]);
  session.completed.push(currentResult());
  session.index++;
  session.attempt = attempt;
  renderQuestion();
});
function quit() {
  return action(async () => {
    if (!confirm("ここで学習を終えますか？")) return;
    await finish(session.attempt.result ? [...session.completed, currentResult()] : session.completed);
  });
}
$("quit").onclick = quit;

function metrics(container, items) {
  container.replaceChildren(...items.map(([label, value]) => {
    const card = element("div", "", "metric");
    card.append(element("span", label), element("strong", value));
    return card;
  }));
}

function fillList(container, items, empty) {
  container.replaceChildren(...(items.length ? items : [empty]).map(text => element("li", text)));
}

function renderResult(results, duration) {
  const wrong = results.filter(item => item.result === "D");
  const hinted = results.filter(item => item.hint);
  const easy = results.filter(item => item.result === "A").length;
  const correct = results.length - wrong.length;
  metrics($("result-metrics"), [
    ["出題数", session.index + 1 + "問"], ["ヒントなし正解", easy + "問"], ["ヒントあり正解", correct - easy + "問"],
    ["不正解", wrong.length + "問"], ["ヒントなし正解率", percent(easy, results.length)],
    ["ヒントを含む正解率", percent(correct, results.length)], ["学習時間", timeLabel(duration)],
  ]);
  for (const [name, items] of [["wrong", wrong], ["hint", hinted]]) {
    fillList($(name + "-list"), items.map(({ q, hint }) => q.sentenceBefore + q.answer + q.sentenceAfter +
      (name === "hint" ? `（第${hint}ヒント）` : "")), "ありません");
    const button = $("review-" + name);
    button.disabled = !items.length;
    button.onclick = () => action(() => start(items.map(item => item.q), session.config, session.originalIds));
  }
  $("retry").onclick = () => action(async () => {
    await refresh();
    const { config, originalIds } = session;
    await start(candidates(config, originalIds), config);
  });
}

function renderHistory() {
  const formatter = new Intl.DateTimeFormat("ja-JP", { dateStyle: "short", timeStyle: "short" });
  fillList($("history"), stats.sessions.slice(0, historyLimit).map(s =>
    `${formatter.format(s.at)}　${s.correct}/${s.count}問 正解　${timeLabel(s.duration)}`), "学習履歴はまだありません。");
  $("more-history").hidden = stats.sessions.length <= historyLimit;
}

function renderStats() {
  const { records, totals, duration } = stats;
  const shown = bank.filter(q => records.has(q.id)).length;
  const weak = bank.filter(q => ["D", "C", "B"].includes(records.get(q.id)?.lastResult)).length;
  metrics($("stats-metrics"), [
    ["登録問題数", bank.length + "問"], ["出題済み", shown + "問"], ["未出題", bank.length - shown + "問"],
    ["ヒントなし正解率", percent(totals.A, totals.A + totals.B + totals.C + totals.D)],
    ["苦手な問題", weak + "問"], ["総学習時間", timeLabel(duration)],
  ]);
  $("grade-progress").replaceChildren(...grades.map(grade => {
    const questions = bank.filter(q => q.grade === grade);
    const done = questions.filter(q => records.has(q.id)).length;
    const row = element("div", "", "grade-row");
    const label = element("p", "");
    label.append(element("strong", grade + "年生"), element("span", `${done} / ${questions.length}問`));
    const progress = document.createElement("progress");
    progress.setAttribute("aria-label", grade + "年生の出題済み問題");
    progress.max = questions.length || 1;
    progress.value = done;
    row.append(label, progress);
    return row;
  }));
  renderHistory();
}

function home() {
  session = null;
  show("home");
  renderSettings();
}

$("settings").onsubmit = e => {
  e.preventDefault();
  if (!db) return;
  action(async () => {
    const config = settings();
    await refresh();
    await start(candidates(config), config);
  });
};
$("home-link").onclick = () => {
  if (busy) return;
  if (view === "quiz") quit();
  else home();
};
$("back").onclick = home;
$("stats-link").onclick = () => action(async () => {
  if (!db) return;
  await refresh();
  historyLimit = 20;
  renderStats();
  show("stats");
});
$("more-history").onclick = () => { historyLimit += 20; renderHistory(); };
$("export").onclick = () => action(async () => {
  const blob = new Blob([JSON.stringify({ version: 1, events: await db.all() }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = element("a", "");
  link.href = url;
  link.download = "monogatari-kanji-records.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
});
$("import").onclick = () => $("backup").click();
$("backup").onchange = () => {
  const file = $("backup").files[0];
  $("backup").value = "";
  if (!file) return;
  action(async () => {
    const events = decodeBackup(JSON.parse(await file.text()));
    if (!confirm("現在の記録を、このファイルの記録に置きかえますか？")) return;
    await db.replace(events);
    await refresh();
    renderStats();
    notice("学習記録を読み込みました。");
  });
};
$("reset").onclick = () => action(async () => {
  if (!confirm("すべての学習記録を消去しますか？ 必要な記録は先にJSONで書き出してください。")) return;
  await db.replace([]);
  await refresh();
  renderStats();
  notice("学習記録を初期化しました。");
});

async function init() {
  try {
    const [questions, storage] = await Promise.all([loadQuestions(), openRecords()]);
    stats = summarize(await storage.all());
    bank = questions;
    db = storage;
    renderSettings();
  } catch (error) {
    $("availability").textContent = "学習を開始できません。";
    notice(error.message);
  }
}
async function enableOffline() {
  if (!("serviceWorker" in navigator)) {
    $("offline").textContent = "オフライン利用にはHTTPSまたはlocalhostで開いてください。";
    return;
  }
  $("offline").textContent = "オフライン利用を準備中…";
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    const message = () => {
      $("offline").textContent = registration.waiting
        ? "更新があります。開いているアプリ画面をすべて閉じてから、開き直してください。"
        : "オフラインで使えます。";
    };
    function watch(worker) {
      worker.addEventListener("statechange", () => {
        if (["installed", "activated"].includes(worker.state)) message();
        if (worker.state === "redundant" && !registration.active) {
          $("offline").textContent = "オフラインの準備に失敗しました。通信を確認して開き直してください。";
        }
      });
    }
    if (registration.installing) watch(registration.installing);
    registration.addEventListener("updatefound", () => watch(registration.installing));
    if (registration.active || registration.waiting) message();
    await navigator.serviceWorker.ready;
    message();
  } catch {
    $("offline").textContent = "オフラインの準備に失敗しました。通信を確認して開き直してください。";
  }
}
init();
enableOffline();

