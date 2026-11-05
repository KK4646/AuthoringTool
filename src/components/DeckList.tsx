"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { deleteDeckAction } from "@/app/decks/actions";
import type { DeckSummary } from "@/lib/slides/decks";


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
}: {
  decks: DeckSummary[];
  hrefBase?: string; // 「開く」の行き先（履歴は /decks、編集タブは /edit）
  openLabel?: string;
  deletable?: boolean; // 削除は履歴でだけ出す
  editHref?: boolean; // 履歴の行から編集タブの画面へ直接行く「直す」ボタンを出す
}) {
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<DeckSummary | null>(null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function confirmDelete() {
    if (!target) return;
    const id = target.id;
    setTarget(null);
    setError("");
    startTransition(async () => {
      try {
        await deleteDeckAction(id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "削除に失敗しました");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {deletable && (
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="w-fit self-end rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform hover:border-[var(--accent)] active:scale-95"
        >
          {editing ? "完了" : "編集"}
        </button>
      )}

      {/* 履歴は表で見せる（ユーザーの指示、2026-11-05）。横に長いときは表の中だけ横に動く */}
      <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
        <table className="w-full min-w-max border-collapse text-base">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-sm text-[var(--muted)]">
              <th className="px-4 py-3 font-medium">タイトル</th>
              <th className="px-4 py-3 font-medium">作成日</th>
              <th className="px-4 py-3 text-right font-medium">中項目</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {decks.map((d) => (
              <tr key={d.id} className="border-b border-[var(--border)] last:border-b-0">
                <td className="max-w-xs truncate px-4 py-3 font-medium">{d.title}</td>
                <td className="whitespace-nowrap px-4 py-3 text-[var(--muted)]">{d.createdLabel}</td>
                <td className="px-4 py-3 text-right">{d.sectionCount}件</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    {/* 文字を押して開く形にはしない（画面移動はボタンで行う。2026-10-22 ユーザーの指示） */}
                    <Link
                      href={`${hrefBase}/${d.id}`}
                      className="shrink-0 rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform hover:border-[var(--accent)] active:scale-95"
                    >
                      {openLabel}
                    </Link>
                    {editHref && (
                      <Link
                        href={`/edit/${d.id}`}
                        className="shrink-0 rounded-lg border border-[var(--accent)] px-4 py-1.5 text-sm text-[var(--accent)] transition-transform active:scale-95"
                      >
                        直す
                      </Link>
                    )}
                    {editing && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setTarget(d)}
                        className="shrink-0 rounded-lg border border-red-600 px-4 py-1.5 text-sm text-red-600 transition-transform active:scale-95 disabled:opacity-50"
                      >
                        削除
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {target && (
        <ConfirmDialog
          message={`「${target.title}」を履歴から削除しますか？元に戻せません。`}
          onConfirm={confirmDelete}
          onCancel={() => setTarget(null)}
        />
      )}
    </div>
  );
}
