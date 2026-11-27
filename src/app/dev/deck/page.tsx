import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { DeckSlides } from "@/components/DeckSlides";
import { loadLayout } from "@/lib/slides/layout";
import { DEV_DECK } from "@/lib/slides/devDeck";

// 開発用：資料全体の見た目を、API（リサーチ）を使わずに確認するページ。本番では出さない。
// 固定の中身（devDeck.ts）をそのままプレビューし、ダウンロードして PowerPoint でも確かめられる
export default async function DevDeckPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  await requireUser("/dev/deck");

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <h1 className="text-2xl font-bold tracking-tight">資料全体の確認（開発用）</h1>
      <DeckSlides id="dev" initialDeck={DEV_DECK} layout={loadLayout()} readOnly />
    </main>
  );
}
