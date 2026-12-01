"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { deleteDecksAction } from "@/app/decks/actions";
import type { DeckSummary } from "@/lib/slides/decks";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import { toast } from "sonner";


/**
 * 履歴の一覧。普段は開くだけで、上の「編集」を押したときだけ各行に削除が出る
 * （誤タップで消さないため。共通ルール「削除など取り消せない操作は編集の奥に置く」）
 */
export function DeckList({
  decks,
  hrefBase = "/decks",
  openLabel = "開く",
  deletable = true,
  editHref = false,
  title,
}: {
  decks: DeckSummary[];
  hrefBase?: string; // 「開く」の行き先（履歴は /decks、編集タブは /edit）
  openLabel?: string;
  deletable?: boolean; // 削除は履歴でだけ出す
  editHref?: boolean; // 履歴の行から編集タブの画面へ直接行く「直す」ボタンを出す
  title: string; // 画面の見出し。右端に表全体への操作（編集）を置く
}) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set()); // 編集中に選んだ履歴
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = decks.length > 0 && selected.size === decks.length;

  function confirmDelete() {
    const ids = [...selected];
    setConfirming(false);
    setError("");
    startTransition(async () => {
      try {
        await deleteDecksAction(ids);
        setSelected(new Set());
        toast.success(`${ids.length}件を削除しました`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "削除に失敗しました");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title={title}
        actions={
          deletable && (
            <>
              {editing && (
                <button
                  type="button"
                  onClick={() => setSelected(allSelected ? new Set() : new Set(decks.map((d) => d.id)))}
                  className={buttonVariants({ variant: "outline" })}
                >
                  {allSelected ? "選択を外す" : "すべて選ぶ"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditing((v) => !v);
                  setSelected(new Set());
                }}
                className={buttonVariants({ variant: "outline" })}
              >
                {editing ? "完了" : "編集"}
              </button>
            </>
          )
        }
      />

      {/* 選んだ行への操作は、行を選んだときだけ表の上に出す（削除はほかのボタンから離して、赤で示す） */}
      {editing && selected.size > 0 && (
        <div className="animate-in fade-in slide-in-from-top-1 flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 duration-150">
          <span className="mr-auto text-sm font-medium text-red-700">{selected.size}件を選択中</span>
          <button
            type="button"
            disabled={isPending}
            onClick={() => setConfirming(true)}
            className={buttonVariants({ variant: "destructive" })}
          >
            選んだ{selected.size}件を削除
          </button>
        </div>
      )}

      {/* 履歴は表で見せる（ユーザーの指示、2026-11-05）。横スクロールを出さないよう、タイトルは折り返す。中項目の数は出さない（2026-12-01） */}
      {/* 表の幅は 48rem までにする。全幅だとタイトルの列だけが広がり、タイトルと作成日の間が空きすぎるため */}
      <div className="max-w-3xl rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        <table className="w-full table-fixed border-collapse text-base">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-sm text-[var(--muted)] [&>th]:sticky [&>th]:top-0 [&>th]:z-[1] [&>th]:bg-[var(--surface)]">
              {editing && <th className="w-14 px-2 py-3 font-medium"><span className="sr-only">選ぶ</span></th>}
              <th className="px-3 py-3 font-medium">タイトル</th>
              {/* 作成日は「12月1日」か「2025年12月1日」なので、年つきでも入る幅にする */}
              <th className="w-40 px-3 py-3 font-medium">作成日</th>
              <th className="w-24 px-3 py-3 font-medium md:w-48">操作</th>
            </tr>
          </thead>
          <tbody>
            {decks.map((d) => (
              <tr key={d.id} className="border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60">
                {editing && (
                  <td className="px-2 py-3">
                    {/* 標準のチェックボックスは使わない（共通ルール）。枠のあるボタンで選ぶ */}
                    <button
                      type="button"
                      aria-pressed={selected.has(d.id)}
                      aria-label={`「${d.title}」を選ぶ`}
                      onClick={() => toggle(d.id)}
                      className={`flex h-8 w-8 items-center justify-center rounded-md border text-sm transition-transform active:scale-90 ${
                        selected.has(d.id)
                          ? "border-red-600 bg-red-600 text-white"
                          : "border-[var(--border-strong)] hover:border-red-600"
                      }`}
                    >
                      {selected.has(d.id) ? "✓" : ""}
                    </button>
                  </td>
                )}
                {/* タイトルは大きく太く、作成日もはっきり読める大きさにする（タイトルと作成日の間が空いて見えないように） */}
                <td className="break-words px-3 py-3.5 text-lg font-bold">{d.title}</td>
                <td className="px-3 py-3.5 text-base font-medium tabular-nums text-[var(--muted)]">{d.createdLabel}</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-2">
                    {/* 文字を押して開く形にはしない（画面移動はボタンで行う。2026-10-22 ユーザーの指示） */}
                    <Link
                      href={`${hrefBase}/${d.id}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      {openLabel}
                    </Link>
                    {editHref && (
                      <Link
                        href={`/edit/${d.id}`}
                        className={buttonVariants({ variant: "secondary", size: "sm", className: "text-[var(--accent)]" })}
                      >
                        直す
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {confirming && (
        <ConfirmDialog
          message={`選んだ${selected.size}件を履歴から削除しますか？元に戻せません。`}
          onConfirm={confirmDelete}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
