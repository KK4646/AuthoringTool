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
          {
            id: "c1",
            name: "〇〇高等専門学校",
            courses: [
              {
                id: "k1",
                clientId: "c1",
                name: "プログラミング基礎",
                language: "",
                totalSessions: 3,
                minutes: null,
                templateId: null,
                curriculum: [],
                doneSessions: [1],
              },
            ],
          },
          { id: "c2", name: "△△スクール", courses: [] },
        ]}
      />
    </main>
  );
}
