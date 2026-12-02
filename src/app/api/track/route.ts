import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { AGE_IDS, DISTRICT_IDS } from "@/lib/i18n";
import { questionsFor } from "@/content";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECRET = /^[0-9a-f-]{72}$/i; // two random uuids generated on the device

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  if (!b || typeof b !== "object" || Array.isArray(b)) return Response.json({ error: "bad json" }, { status: 400 });
  const { id, secret, lang, age, district, lesson, answers } = b;
  const ok =
    typeof id === "string" && UUID.test(id) &&
    typeof secret === "string" && SECRET.test(secret) &&
    (lang === "kk" || lang === "ru") &&
    typeof age === "string" && AGE_IDS.has(age) &&
    typeof district === "string" && DISTRICT_IDS.has(district);
  if (!ok) return Response.json({ error: "bad profile" }, { status: 400 });

  // Only a hash of the device secret is stored: nobody can write results into someone else's profile.
  // Profiles created before the secret existed (profile_key null) are claimed by their first request.
  const key = createHash("sha256").update(secret).digest("hex");
  const sql = db();

  if (lesson === undefined) {
    const rows = (await sql`insert into participants (id, lang, age_group, district, profile_key)
      values (${id}, ${lang}, ${age}, ${district}, ${key})
      on conflict (id) do update set lang = excluded.lang, age_group = excluded.age_group,
        district = excluded.district, last_seen = now(), profile_key = excluded.profile_key
      where participants.profile_key is null or participants.profile_key = excluded.profile_key
      returning id`) as unknown[];
    return rows.length ? Response.json({ ok: true }) : Response.json({ error: "profile mismatch" }, { status: 403 });
  }

  // The device sends chosen option numbers; the score is computed here, so it cannot be forged.
  const questions = typeof lesson === "string" ? questionsFor(lesson) : undefined;
  if (!questions || !Array.isArray(answers) || answers.length !== questions.length ||
    answers.some((a, i) => !Number.isInteger(a) || !questions[i].options[a as number]))
    return Response.json({ error: "bad result" }, { status: 400 });
  const total = questions.length;
  const score = (answers as number[]).filter((a, i) => questions[i].options[a].correct).length;

  // One round trip: make sure the participant exists and owns this key, then keep the best result per lesson.
  const rows = (await sql`with p as (
      insert into participants (id, lang, age_group, district, profile_key) values (${id}, ${lang}, ${age}, ${district}, ${key})
      on conflict (id) do update set last_seen = now(), profile_key = excluded.profile_key
      where participants.profile_key is null or participants.profile_key = excluded.profile_key
      returning id
    )
    insert into progress (participant_id, lesson_id, score, total)
    select id, ${lesson}, ${score}, ${total} from p
    on conflict (participant_id, lesson_id) do update
      set score = greatest(progress.score, excluded.score), total = excluded.total, completed_at = now()
    returning score`) as unknown[];
  return rows.length ? Response.json({ ok: true }) : Response.json({ error: "profile mismatch" }, { status: 403 });
}
