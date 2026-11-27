"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { deleteDecksAction } from "@/app/decks/actions";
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
      } catch (e) {
        setError(e instanceof Error ? e.message : "削除に失敗しました");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {deletable && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {editing && (
            <>
              <button
                type="button"
                onClick={() => setSelected(allSelected ? new Set() : new Set(decks.map((d) => d.id)))}
                className="rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform hover:border-[var(--accent)] active:scale-95"
              >
                {allSelected ? "選択を外す" : "すべて選ぶ"}
              </button>
              <button
                type="button"
                disabled={selected.size === 0 || isPending}
                onClick={() => setConfirming(true)}
                className="rounded-lg border border-red-600 px-4 py-1.5 text-sm text-red-600 transition-transform active:scale-95 disabled:opacity-40"
              >
                選んだ{selected.size}件を削除
              </button>
            </>
          )}
        <button
          type="button"
          onClick={() => {
            setEditing((v) => !v);
            setSelected(new Set());
          }}
          className="w-fit rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform hover:border-[var(--accent)] active:scale-95"
        >
          {editing ? "完了" : "編集"}
        </button>
        </div>
      )}

      {/* 履歴は表で見せる（ユーザーの指示、2026-11-05）。横スクロールを出さないよう、タイトルは折り返し、スマホでは中項目の列を隠す */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        <table className="w-full table-fixed border-collapse text-base">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-sm text-[var(--muted)]">
              {editing && <th className="w-14 px-2 py-3 font-medium"><span className="sr-only">選ぶ</span></th>}
              <th className="px-3 py-3 font-medium">タイトル</th>
              <th className="w-28 px-3 py-3 font-medium">作成日</th>
              <th className="hidden w-20 px-3 py-3 text-right font-medium md:table-cell">中項目</th>
              <th className="w-24 px-3 py-3 font-medium md:w-48">操作</th>
            </tr>
          </thead>
          <tbody>
            {decks.map((d) => (
              <tr key={d.id} className="border-b border-[var(--border)] last:border-b-0">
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
                <td className="break-words px-3 py-3 font-medium">{d.title}</td>
                <td className="px-3 py-3 text-sm text-[var(--muted)]">{d.createdLabel}</td>
                <td className="hidden px-3 py-3 text-right md:table-cell">{d.sectionCount}件</td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-2">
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
