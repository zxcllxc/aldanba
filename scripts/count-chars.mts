import { LESSONS } from "../src/content";
const c = { kk: 0, ru: 0 }; let n = 0;
for (const l of LESSONS) for (const s of [...l.beats.map((b) => b.say), ...[...l.quiz, l.final].flatMap((q) => [q.q, q.explain])]) { c.kk += s.kk.length; c.ru += s.ru.length; n++; }
console.log(JSON.stringify({ lines: n, ...c, total: c.kk + c.ru }));
