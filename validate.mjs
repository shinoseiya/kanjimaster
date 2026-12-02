import { readFile } from "node:fs/promises";
import { grades, validateQuestions } from "./js/quiz.js";

const read = async name => JSON.parse(await readFile(new URL("./data/" + name + ".json", import.meta.url), "utf8"));
try {
  const [table, ...groups] = await Promise.all([read("kanji-grades"), ...grades.map(g => read("grade" + g))]);
  const questions = validateQuestions(groups, table);
  console.log(`検証成功: 全${questions.length}問（${groups.map((group, i) => `${i + 1}年 ${group.length}問`).join("、")}）`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

