"use client";
import { FINAL_ID, FINAL_PASS, LESSONS } from "@/content";
import { TestView } from "@/components/TestView";
import { UI } from "@/lib/i18n";

const QUESTIONS = LESSONS.map((l) => l.final);

export default function Final() {
  return (
    <TestView
      id={FINAL_ID}
      title={{ kk: `🎓 ${UI.final.kk}`, ru: `🎓 ${UI.final.ru}` }}
      questions={QUESTIONS}
      pass={FINAL_PASS}
      passText={UI.finalPass}
      failText={UI.finalFail}
      onPass={{ href: "/certificate", label: { kk: `🎓 ${UI.certificate.kk}`, ru: `🎓 ${UI.certificate.ru}` } }}
    />
  );
}
