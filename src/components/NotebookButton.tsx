"use client";

import { downloadNotebook } from "@/lib/slides/download";
import type { Deck } from "@/lib/slides/types";

// まとめ課題のノート（.ipynb）のダウンロード。課題が1つも無い資料には出さない
export function NotebookButton({ deck }: { deck: Deck }) {
  if (!deck.sections.some((s) => s.task)) return null;
  return (
    <button
      type="button"
      onClick={() => downloadNotebook(deck)}
      className="w-fit rounded-lg border border-[var(--border)] px-5 py-2 text-sm text-[var(--foreground)] transition-transform active:scale-95"
    >
      まとめ課題のノート（.ipynb）
    </button>
  );
}
