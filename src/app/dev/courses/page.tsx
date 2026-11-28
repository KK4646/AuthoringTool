import { notFound } from "next/navigation";
import { CourseManager } from "@/components/CourseManager";

// 開発用：授業タブ（CourseManager）を見本のデータでログインなしに見て触るページ。本番では出さない。
// 保存（サーバーの操作）はログインが要るので、ここでは表示と入力の動きだけを確かめる
export default function DevCoursesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <CourseManager
        title="授業"
        clients={[
          {
            id: "c1",
            name: "〇〇株式会社",
            courses: [
              {
                id: "k1",
                clientId: "c1",
                name: "プログラミング基礎",
                language: "",
                totalSessions: 15,
                minutes: null,
                templateId: null,
                curriculum: [],
                doneSessions: [1, 2],
              },
            ],
          },
          { id: "c2", name: "△△スクール", courses: [] },
        ]}
      />
    </main>
  );
}
