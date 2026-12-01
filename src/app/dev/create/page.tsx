import { notFound } from "next/navigation";
import { DeckForm } from "@/components/DeckForm";
import { loadLayout } from "@/lib/slides/layout";

// 開発用：作成画面（DeckForm）を見本のクライアントでログインなしに見て触るページ。本番では出さない。
// リサーチ（API）は押さない前提で、段階の開き方や入力の動きだけを確かめる
export default function DevCreatePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <DeckForm
        templates={[]}
        layout={loadLayout()}
        clients={[
          { id: "c1", name: "〇〇高等専門学校" },
          { id: "c2", name: "△△スクール" },
        ]}
        // 見本はサーバーから読めないので、授業を最初から渡す
        preloadedCourses={{
          c1: [
            {
              id: "k1",
              clientId: "c1",
              name: "プログラミング基礎",
              language: "",
              firstSessions: 3,
                secondSessions: null,
              minutes: null,
              templateId: null,
              curriculum: [
                { theme: "変数と型", topics: [], excludes: [] },
                { theme: "条件分岐", topics: [], excludes: [] },
              ],
                curriculumSecond: [],
              doneSessions: { first: [1], second: [] },
            },
          ],
          c2: [],
        }}
      />
    </main>
  );
}
