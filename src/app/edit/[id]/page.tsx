import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { DeckSlides } from "@/components/DeckSlides";
import { FreeEditor } from "@/components/FreeEditor";
import { SwitchToFreeEditor } from "@/components/SwitchToFreeEditor";
import { getDeck } from "@/lib/slides/decks";
import { loadLayout } from "@/lib/slides/layout";

// 編集タブの資料1件。置き方の変更・文字の手直し・ダウンロードはここでする。自由編集に切り替え済みなら FreeEditor
export default async function EditDeckPage({ params }: PageProps<"/edit/[id]">) {
  const { id } = await params;
  await requireUser(`/edit/${id}`);
  const found = await getDeck(id);
  if (!found) notFound();
  const { deck, slides } = found;
  const layout = loadLayout();

  return (
    // 自由編集は枠をドラッグするので、PC では広く取る（共通ルールの「スマホ幅に寄せる」の例外。段階2）
    <main className={`mx-auto flex w-full flex-col gap-6 px-4 py-6 ${slides ? "max-w-md lg:max-w-4xl" : "max-w-md"}`}>
      <Link
        href="/edit"
        className="w-fit rounded-lg border border-[var(--border)] px-3 py-1 text-xs transition-transform hover:border-[var(--accent)] active:scale-95"
      >
        ← 編集の一覧へ
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{deck.title}</h1>
        {deck.subtitle && <p className="text-sm">{deck.subtitle}</p>}
      </header>

      {slides ? (
        <FreeEditor id={id} title={deck.title} initialSlides={slides} layout={layout} />
      ) : (
        <>
          <SwitchToFreeEditor id={id} deck={deck} layout={layout} />
          <DeckSlides id={id} initialDeck={deck} layout={layout} />
        </>
      )}
    </main>
  );
}
