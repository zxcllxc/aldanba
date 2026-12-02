"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { L, Question } from "@/content/types";
import { Quiz } from "./Quiz";
import { Owl } from "./Brand";
import { SyncStatus } from "./SyncStatus";
import { UI } from "@/lib/i18n";
import { useVoice } from "@/lib/voice";
import { getProfile, saveResult, type Profile } from "@/lib/store";

/** A standalone test (final test or topic exam): questions -> score -> pass/fail screen. */
export function TestView({
  id, title, questions, pass, passText, failText, onPass,
}: {
  id: string;
  title: L;
  questions: Question[];
  pass: number;
  passText: L;
  failText: L;
  onPass?: { href: string; label: L };
}) {
  const router = useRouter();
  const [p, setP] = useState<Profile | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [saved, setSaved] = useState(true);
  const [round, setRound] = useState(0);
  const voice = useVoice(p?.lang ?? "kk");

  useEffect(() => {
    const profile = getProfile();
    if (!profile) return router.replace("/");
    setP(profile);
  }, [router]);

  if (!p) return null;
  const lang = p.lang;

  if (score === null)
    return (
      <main className="mx-auto w-full max-w-[480px] flex-1 px-4 py-4">
        <header className="mb-3 flex items-center gap-3">
          <Link href="/learn" onClick={() => voice.stop()} className="grid h-12 w-12 place-items-center rounded-full bg-white text-2xl shadow" aria-label={UI.toMap[lang]}>←</Link>
          <h1 className="text-xl font-extrabold">{title[lang]}</h1>
        </header>
        <Quiz
          key={round}
          questions={questions}
          lang={lang}
          voice={voice}
          onDone={(s, answers) => {
            setSaved(saveResult(id, s, questions.length, answers));
            setScore(s);
          }}
        />
      </main>
    );

  const passed = score >= pass;
  return (
    <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col items-center justify-center gap-5 px-6 text-center">
      <Owl size={130} className="pop" />
      <div className="text-6xl font-extrabold">{score}/{questions.length}</div>
      <SyncStatus lesson={id} lang={lang} saved={saved} />
      <h1 className="text-2xl font-extrabold">{passed ? passText[lang] : failText[lang]}</h1>
      {passed && onPass ? (
        <Link href={onPass.href} className="w-full rounded-2xl bg-gold py-4 text-xl font-extrabold shadow">{onPass.label[lang]}</Link>
      ) : (
        !passed && (
          <button onClick={() => { setScore(null); setRound((r) => r + 1); }} className="w-full rounded-2xl bg-gold py-4 text-xl font-extrabold shadow">
            ↻ {UI.retry[lang]}
          </button>
        )
      )}
      <Link href="/learn" className="py-2 font-bold text-sky">{UI.toMap[lang]}</Link>
    </main>
  );
}
