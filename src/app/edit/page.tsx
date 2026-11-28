import { requireUser } from "@/lib/auth";
import { DeckList } from "@/components/DeckList";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { HistoryIcon } from "@/components/TabIcons";
import { listDeckSummaries } from "@/lib/slides/decks";

// 編集タブ。直す資料を選ぶ（作成が終わったときは、その資料の編集画面へ直接移る）
export default async function EditListPage() {
  await requireUser("/edit");
  const decks = await listDeckSummaries();

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      {decks.length === 0 ? (
        <>
        <PageHeader title="編集" />
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
          <EmptyState
            icon={<HistoryIcon active size={28} />}
            title="まだ作ったスライドはありません"
            description="作成タブで題材と構成を入れると、ここに並びます。"
            action={{ label: "スライドを作成", href: "/" }}
          />
        </div>
        </>
      ) : (
        <DeckList decks={decks} hrefBase="/edit" openLabel="編集" deletable={false} title="編集" />
      )}
    </main>
  );
}
