"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveFreeSlidesAction } from "@/app/decks/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { deckToFreeSlides } from "@/lib/slides/elements";
import type { Layout } from "@/lib/slides/layout";
import type { Deck } from "@/lib/slides/types";

/**
 * 自由編集（パワポ風）への切り替え。今のスライド案から要素の一覧を作って保存する。
 * 切り替えると、置き方の自動配置・スライドの並べ替え・調べ直しはこの資料では使えなくなる（戻せない）ので、確認を挟む
 */
export function SwitchToFreeEditor({ id, deck, layout }: { id: string; deck: Deck; layout: Layout }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setConfirming(false);
    setBusy(true);
    setError("");
    const result = await saveFreeSlidesAction(id, deckToFreeSlides(deck, layout));
    if (result.error) {
      setBusy(false);
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1 rounded-lg border border-[var(--border)] p-3">
      <p className="text-sm font-medium">パワポ風の自由編集</p>
      <p className="text-xs text-[var(--muted)]">
        文字や図の枠を自由に動かし、大きさや色を変えられます。切り替えると、この資料では置き方の自動配置・並べ替え・調べ直しが使えなくなり、元には戻せません。
      </p>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        disabled={busy}
        className="mt-1 w-fit rounded-full border border-[var(--accent)] px-4 py-1.5 text-sm text-[var(--accent)] transition-transform active:scale-95 disabled:opacity-50"
      >
        {busy ? "切り替えています…" : "自由編集に切り替える"}
      </button>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {confirming && (
        <ConfirmDialog
          message="自由編集に切り替えます。この資料では置き方の自動配置・並べ替え・調べ直しが使えなくなり、元に戻せません。"
          confirmLabel="切り替える"
          onConfirm={run}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
