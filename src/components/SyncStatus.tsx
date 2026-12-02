"use client";
import { useEffect, useState } from "react";
import type { Lang } from "@/content/types";
import { SYNC_EVENT, flush, isPending } from "@/lib/store";

/** Tells the person whether their result reached the server (useful on weak village internet). */
export function SyncStatus({ lesson, lang, saved }: { lesson: string; lang: Lang; saved: boolean }) {
  const [pending, setPending] = useState(() => isPending(lesson));
  useEffect(() => {
    const update = () => setPending(isPending(lesson));
    const retry = () => void flush();
    window.addEventListener(SYNC_EVENT, update);
    window.addEventListener("online", retry);
    update();
    return () => {
      window.removeEventListener(SYNC_EVENT, update);
      window.removeEventListener("online", retry);
    };
  }, [lesson]);

  const kk = lang === "kk";
  const text = !saved
    ? kk ? "⚠️ Нәтиже сақталмады: браузер жадқа жазуға рұқсат бермейді." : "⚠️ Результат не сохранился: браузер запретил запись."
    : pending
      ? kk ? "⏳ Нәтиже телефонда сақталды, интернет болғанда жіберіледі." : "⏳ Результат сохранён на телефоне и отправится, когда будет интернет."
      : kk ? "✅ Нәтиже сақталды." : "✅ Результат сохранён.";
  return (
    <div className="w-full rounded-2xl bg-white px-4 py-3 text-sm text-muted" role="status">
      {text}
      {saved && pending && (
        <button onClick={() => void flush()} className="ml-2 min-h-10 font-bold text-sky underline">
          {kk ? "Қайта жіберу" : "Отправить ещё раз"}
        </button>
      )}
    </div>
  );
}
