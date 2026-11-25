import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EXAMS, EXAM_PASS, examId } from "@/content";
import { LEVELS } from "@/content/levels";
import { TestView } from "@/components/TestView";
import { UI } from "@/lib/i18n";

export function generateStaticParams() {
  return LEVELS.map((l) => ({ level: String(l.id) }));
}

async function Exam({ params }: { params: Promise<{ level: string }> }) {
  const n = Number((await params).level);
  const level = LEVELS.find((l) => l.id === n);
  if (!level || !EXAMS[n]) notFound();
  return (
    <TestView
      key={n}
      id={examId(n)}
      title={{ kk: `📝 ${level.title.kk}`, ru: `📝 ${level.title.ru}` }}
      questions={EXAMS[n]}
      pass={EXAM_PASS}
      passText={UI.examPass}
      failText={UI.examFail}
    />
  );
}

export default function ExamPage({ params }: PageProps<"/exam/[level]">) {
  return (
    <Suspense fallback={null}>
      <Exam params={params} />
    </Suspense>
  );
}
