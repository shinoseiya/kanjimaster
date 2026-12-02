export const grades = [1, 2, 3, 4, 5, 6];
export const modes = {
  random: "ランダム出題", unseen: "未出題を優先", weak: "苦手な問題を優先",
  wrong: "間違えたことのある問題", hinted: "ヒントを使ったことのある問題",
};

export function validateQuestions(groups, table) {
  const expected = [80, 160, 200, 202, 193, 191];
  if (!Array.isArray(table) || table.length !== 6 ||
      !table.every((row, i) => typeof row === "string" && [...row].length === expected[i]) ||
      new Set([...table.join("")]).size !== 1026) throw new Error("漢字配当表が不正です。");
  const levels = new Map(table.flatMap((row, i) => [...row].map(char => [char, i + 1])));
  const seen = new Set();
  const errors = [];
  const required = ["id", "word", "reading", "partOfSpeech", "question", "answer", "category"];
  groups.forEach((group, index) => {
    const grade = index + 1;
    if (!Array.isArray(group)) { errors.push(grade + "年のデータが配列ではありません。"); return; }
    group.forEach((q, i) => {
      const label = `${grade}年 ${i + 1}件目`;
      if (!q || required.some(key => typeof q[key] !== "string" || !q[key].trim()) ||
          ["sentenceBefore", "sentenceAfter"].some(key => typeof q[key] !== "string") ||
          !Array.isArray(q.alternativeAnswers) || !Array.isArray(q.kanji)) {
        errors.push(label + " の必須項目が不足しています。"); return;
      }
      if (!/^K[0-9]{6,}$/.test(q.id) || seen.has(q.id)) errors.push(label + " のIDが不正または重複しています。");
      seen.add(q.id);
      if (!/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(q.question)) errors.push(q.id + " の出題語は仮名で入力してください。");
      const chars = [...new Set(q.answer.match(/\p{Script=Han}/gu) || [])];
      if (!chars.length || q.kanji.length !== chars.length || chars.some(c => !q.kanji.includes(c))) {
        errors.push(q.id + " の漢字一覧と正解が一致しません。");
      }
      const gradeMatches = q.category === "社会"
        ? q.sourceGrade === grade
        : Math.max(...chars.map(c => levels.get(c) || Infinity)) === grade;
      if (q.grade !== grade || !gradeMatches ||
          q.alternativeAnswers.some(answer => typeof answer !== "string" || !answer.trim() ||
          (q.category !== "社会" && [...answer.matchAll(/\p{Script=Han}/gu)].some(([c]) => !levels.has(c) || levels.get(c) > grade)))) {
        errors.push(q.id + " の学年または解答の漢字が不正です。");
      }
    });
  });
  if (errors.length) throw new Error(errors.slice(0, 12).join("\n"));
  return groups.flat();
}

export async function loadQuestions() {
  const files = ["kanji-grades", ...grades.map(grade => "grade" + grade)];
  const [table, ...groups] = await Promise.all(files.map(async name => {
    const response = await fetch(new URL("../data/" + name + ".json", import.meta.url));
    if (!response.ok) throw new Error(name + ".json を読み込めません。");
    return response.json();
  }));
  return validateQuestions(groups, table);
}

const difficulty = { D: 0, C: 1, B: 2, A: 4 };
export function selectQuestions(bank, records, settings, previous = new Set(), random = Math.random) {
  const eligible = bank.filter(q => {
    const record = records.get(q.id);
    return settings.grades.includes(q.grade) &&
      (settings.mode !== "wrong" || record?.D > 0) &&
      (settings.mode !== "hinted" || record?.hinted > 0);
  }).map(q => ({ q, record: records.get(q.id), tie: random(), repeated: previous.has(q.id) }));
  function priority(record) {
    if (settings.mode === "weak") return difficulty[record?.lastResult] ?? 3;
    if (settings.mode === "unseen") return Number(Boolean(record));
    return 0;
  }
  eligible.sort((a, b) => Number(a.repeated) - Number(b.repeated) ||
    priority(a.record) - priority(b.record) || a.tie - b.tie);
  return eligible.slice(0, settings.count || eligible.length).map(item => item.q);
}

export function resultFor(correct, hint) {
  return correct ? ["A", "B", "C"][hint] : "D";
}

