"use client";

import { useState } from "react";
import { previewDiagramCleanupAction, runDiagramCleanupAction } from "@/app/diagrams/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";

/**
 * 使われていない図の画像の整理。まず調べて件数を見せ、確認ダイアログで了承してから消す。
 * 履歴の図解が使っている画像は消さない（記法を直した後に残った古い画像だけが対象）
 */
export function DiagramCleanup() {
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ count: number; bytes: number } | null>(null);
  const [message, setMessage] = useState("");

  async function check() {
    setBusy(true);
    setMessage("");
    const result = await previewDiagramCleanupAction();
    setBusy(false);
    if (result.error) setMessage(result.error);
    else if (result.count === 0) setMessage("使っていない図の画像はありません。");
    else setFound(result);
  }

  async function run() {
    setFound(null);
    setBusy(true);
    const result = await runDiagramCleanupAction();
    setBusy(false);
    setMessage(result.error ?? `${result.deleted}件の図の画像を削除しました。`);
  }

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">図の画像の整理</h2>
      <p className="text-xs text-[var(--muted)]">図の記法を直すと、前の画像が残り続けます。使っていないものを調べて削除できます。</p>
      <button
        type="button"
        onClick={check}
        disabled={busy}
        className="w-fit rounded-full border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95 disabled:opacity-50"
      >
        {busy ? "調べています…" : "使っていない画像を調べる"}
      </button>
      {message && <p className="text-sm">{message}</p>}
      {found && (
        <ConfirmDialog
          message={`使っていない図の画像が${found.count}件（約${Math.max(1, Math.round(found.bytes / 1024))}KB）あります。削除すると元に戻せません。`}
          onConfirm={run}
          onCancel={() => setFound(null)}
        />
      )}
    </section>
  );
}
