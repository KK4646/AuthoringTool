import type { ReactNode } from "react";

/**
 * 画面の見出しの行。左に見出し、右端に「この画面全体・この表全体への操作」（追加・編集など）を置く。
 * ボタンの置き場所を画面ごとにばらばらにしないため、見出しのある一覧画面はこれを使う
 */
export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="mr-auto text-2xl font-bold tracking-tight">{title}</h1>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
