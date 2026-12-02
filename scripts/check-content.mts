// Release gate (idea by Almaz): content is well-formed and every voiced line has its mp3.
// Usage: npx tsx scripts/check-content.mts
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { EXAMS, LESSONS } from "../src/content";
import { LEVELS } from "../src/content/levels";
import { audioKey } from "../src/lib/audio-key";
import type { Question } from "../src/content/types";

const AUDIO = join(import.meta.dirname, "..", "public", "audio");
const need = new Set<string>();
const voiced = (lang: string, voice: string, text: string) => {
  assert.ok(text.trim(), `empty ${lang} line`);
  need.add(audioKey(lang, voice, text));
};
const checkQuestion = (q: Question, where: string) => {
  assert.equal(q.options.filter((o) => o.correct).length, 1, `${where}: exactly one correct option`);
  for (const lang of ["kk", "ru"] as const) {
    voiced(lang, "n", q.q[lang]);
    voiced(lang, "n", q.explain[lang]);
    for (const o of q.options) assert.ok(o.text[lang].trim(), `${where}: empty ${lang} option`);
  }
};

assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length, "duplicate lesson id");
for (const l of LESSONS) {
  assert.ok(LEVELS.some((lv) => lv.id === l.level), `${l.id}: unknown level`);
  for (const lang of ["kk", "ru"] as const) for (const b of l.beats) voiced(lang, b.voice ?? "n", b.say[lang]);
  [...l.quiz, l.final].forEach((q, i) => checkQuestion(q, `${l.id} q${i + 1}`));
}
for (const lv of LEVELS) {
  assert.ok(EXAMS[lv.id]?.length, `level ${lv.id}: no exam`);
  EXAMS[lv.id].forEach((q, i) => checkQuestion(q, `exam${lv.id} q${i + 1}`));
}

const missing = [...need].filter((k) => !existsSync(join(AUDIO, `${k}.mp3`)) || statSync(join(AUDIO, `${k}.mp3`)).size < 1024);
console.log(`${LESSONS.length} lessons, ${LEVELS.length} exams OK. Audio: ${need.size - missing.length}/${need.size}`);
if (missing.length) console.error(`missing mp3 (run npm run tts): ${missing.slice(0, 10).join(", ")}`);
assert.equal(missing.length, 0, `${missing.length} voiced lines have no mp3`);
