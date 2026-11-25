// Generates narration mp3 for every line (both languages) with edge-tts.
// Usage: npx tsx scripts/tts.mts   (needs: python -m pip install edge-tts)
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { EXAMS, LESSONS } from "../src/content";
import { AUDIO_VERSION, audioKey } from "../src/lib/audio-key";

const run = promisify(execFile);
const OUT = join(import.meta.dirname, "..", "public", "audio");
const VOICES: Record<string, Record<string, string[]>> = {
  kk: {
    n: ["--voice", "kk-KZ-AigulNeural", "--rate=-8%"],
    s: ["--voice", "kk-KZ-DauletNeural", "--rate=+5%"],
    v: ["--voice", "kk-KZ-AigulNeural", "--pitch=+25Hz"],
  },
  ru: {
    n: ["--voice", "ru-RU-SvetlanaNeural", "--rate=-8%"],
    s: ["--voice", "ru-RU-DmitryNeural", "--rate=+5%"],
    v: ["--voice", "ru-RU-SvetlanaNeural", "--pitch=+25Hz"],
  },
};

type Job = { lang: "kk" | "ru"; voice: string; text: string };
const jobs = new Map<string, Job>();
for (const lang of ["kk", "ru"] as const) {
  for (const l of LESSONS) {
    for (const b of l.beats) {
      const voice = b.voice ?? "n";
      jobs.set(audioKey(lang, voice, b.say[lang]), { lang, voice, text: b.say[lang] });
    }
  }
  // Questions are read by the narrator: lesson quizzes, final test, topic exams.
  for (const q of [...LESSONS.flatMap((l) => [...l.quiz, l.final]), ...Object.values(EXAMS).flat()]) {
    jobs.set(audioKey(lang, "n", q.q[lang]), { lang, voice: "n", text: q.q[lang] });
    jobs.set(audioKey(lang, "n", q.explain[lang]), { lang, voice: "n", text: q.explain[lang] });
  }
}

mkdirSync(OUT, { recursive: true });
const ok = (f: string) => existsSync(f) && statSync(f).size > 1024; // failed runs leave empty files
const todo = [...jobs].filter(([k]) => !ok(join(OUT, `${k}.mp3`)));
console.log(`lines: ${jobs.size}, to generate: ${todo.length}`);

// ElevenLabs (paid, best quality) when ELEVENLABS_API_KEY is set in .env.local; otherwise free edge-tts.
// Voice IDs come from the ElevenLabs Voice Library: n = narrator (female), s = scammer (male), v = victim/relative.
const ELEVEN = process.env.ELEVENLABS_API_KEY;
const ELEVEN_MODEL = process.env.ELEVENLABS_MODEL || "eleven_v4";
const ELEVEN_VOICES: Record<string, string | undefined> = {
  n: process.env.ELEVENLABS_VOICE_N, s: process.env.ELEVENLABS_VOICE_S, v: process.env.ELEVENLABS_VOICE_V ?? process.env.ELEVENLABS_VOICE_N,
};
if (ELEVEN && todo.length) {
  if (!AUDIO_VERSION) throw new Error("Set AUDIO_VERSION in src/lib/audio-key.ts (e.g. \"eleven|\") so the new voice gets new file names.");
  if (!ELEVEN_VOICES.n || !ELEVEN_VOICES.s) throw new Error("Set ELEVENLABS_VOICE_N and ELEVENLABS_VOICE_S in .env.local");
  // Check language support before spending any characters.
  const models = (await (await fetch("https://api.elevenlabs.io/v1/models", { headers: { "xi-api-key": ELEVEN } })).json()) as { model_id: string; languages?: { language_id: string }[] }[];
  const langs = models.find((m) => m.model_id === ELEVEN_MODEL)?.languages?.map((l) => l.language_id) ?? [];
  for (const need of ["kk", "ru"]) if (!langs.some((l) => l.startsWith(need))) throw new Error(`${ELEVEN_MODEL} does not list language "${need}": ${langs.join(",")}`);
  console.log(`engine: ElevenLabs ${ELEVEN_MODEL}, chars: ${todo.reduce((n, [, j]) => n + j.text.length, 0)}`);
}

async function eleven(j: Job, file: string) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_VOICES[j.voice]}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": ELEVEN!, "content-type": "application/json" },
    body: JSON.stringify({ text: j.text.trim(), model_id: ELEVEN_MODEL, language_code: j.lang }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

let failed = 0;
async function worker() {
  while (todo.length) {
    const [key, j] = todo.shift()!;
    const file = join(OUT, `${key}.mp3`);
    if (ELEVEN) {
      try {
        await eleven(j, file);
        if (!ok(file)) throw new Error("empty audio");
      } catch (e) {
        failed++;
        console.error("FAILED", key, j.text.slice(0, 40), (e as Error).message);
      }
      continue;
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      // edge-tts sometimes returns no audio for --rate on some lines: later attempts drop rate/pitch
      const args = attempt === 1 ? VOICES[j.lang][j.voice] : VOICES[j.lang][j.voice].slice(0, 2);
      try {
        if (attempt < 3) {
          await run("python", ["-m", "edge_tts", ...args, "--text", j.text.trim(), "--write-media", file]);
        } else {
          // Some voices intermittently fail on long sentences: voice each short part, then join mp3 frames.
          const parts = j.text.split(/(?<=[.!?,])\s+/).filter(Boolean);
          const bufs: Buffer[] = [];
          for (const [i, part] of parts.entries()) {
            const tmp = `${file}.${i}.part`;
            await run("python", ["-m", "edge_tts", ...args, "--text", part, "--write-media", tmp]);
            if (!ok(tmp)) throw new Error(`empty part: ${part}`);
            bufs.push(readFileSync(tmp));
            unlinkSync(tmp);
          }
          writeFileSync(file, Buffer.concat(bufs));
        }
        if (ok(file)) break;
        throw new Error("empty audio");
      } catch (e) {
        if (attempt === 3) {
          if (existsSync(file)) unlinkSync(file);
          failed++;
          console.error("FAILED", key, j.text.slice(0, 40), (e as Error).message.slice(0, 120));
        }
      }
    }
  }
}
await Promise.all(Array.from({ length: ELEVEN ? 4 : 8 }, worker)); // ElevenLabs plans allow few parallel requests

// Remove audio for lines that no longer exist (text was edited).
let removed = 0;
for (const f of readdirSync(OUT)) {
  if (f.endsWith(".mp3") && !jobs.has(f.slice(0, -4))) {
    unlinkSync(join(OUT, f));
    removed++;
  }
}
writeFileSync(join(OUT, "README.txt"), "Generated by scripts/tts.mts — do not edit by hand.\n");
console.log(`done. failed: ${failed}, removed stale: ${removed}`);
if (failed) process.exit(1);
