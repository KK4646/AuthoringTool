import { notFound } from "next/navigation";
import { ClientList, CourseManager } from "@/components/CourseManager";
import type { Client } from "@/lib/slides/courses";

// 開発用：クライアントタブ（一覧の ClientList と、1件の画面の CourseManager）を見本のデータでログインなしに見て触るページ。本番では出さない。
// 保存（サーバーの操作）はログインが要るので、ここでは表示と入力の動きだけを確かめる
export default function DevCoursesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <ClientList clients={SAMPLE} />
      <hr className="border-[var(--border)]" />
      <CourseManager clients={[SAMPLE[0]]} single />
    </main>
  );
}

const SAMPLE: Client[] = [
          {
            id: "c1",
            name: "〇〇株式会社",
            courses: [
              {
                id: "k1",
                clientId: "c1",
                name: "プログラミング基礎",
                language: "",
                firstSessions: 15,
                secondSessions: null,
                minutes: null,
                templateId: null,
                curriculum: [],
                curriculumSecond: [],
                doneSessions: { first: [1, 2], second: [] },
              },
            ],
          },
          { id: "c2", name: "△△スクール", courses: [] },
        ];
