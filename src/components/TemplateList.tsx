"use client";

import { useState, useTransition } from "react";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { TemplateIcon } from "@/components/TabIcons";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { deleteTemplateAction } from "@/app/templates/actions";
import type { Template } from "@/lib/slides/templates";

/**
 * 中項目のテンプレートの一覧。普段は見るだけで、上の「編集」を押したときだけ各行に削除が出る
 * （誤タップで消さないため。共通ルール「削除など取り消せない操作は編集の奥に置く」）
 */
export function TemplateList({ templates, title }: { templates: Template[]; title: string }) {
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<Template | null>(null);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  if (templates.length === 0) {
    return (
      <div className="flex flex-col gap-6">
      <PageHeader title={title} />
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
        <EmptyState
          icon={<TemplateIcon active size={28} />}
          title="テンプレートはまだありません"
          description="作成画面の構成の枠で、今の中項目をテンプレートとして保存できます。"
          action={{ label: "スライドを作成", href: "/" }}
        />
      </div>
      </div>
    );
  }

  function confirmDelete() {
    if (!target) return;
    const id = target.id;
    setTarget(null);
    setError("");
    startTransition(async () => {
      try {
        await deleteTemplateAction(id);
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
          <button type="button" onClick={() => setEditing((v) => !v)} className={buttonVariants({ variant: "outline" })}>
            {editing ? "完了" : "編集"}
          </button>
        }
      />

      <ul className="flex flex-col gap-2">
        {templates.map((t) => (
          <li
            key={t.id}
            className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{t.name}</span>
              <span className="truncate text-xs text-[var(--muted)]">
                {t.sections
                  .map((o) => (o.subheadings.length > 0 ? `${o.heading}（小項目${o.subheadings.length}）` : o.heading))
                  .join(" / ")}
              </span>
            </div>
            {editing && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => setTarget(t)}
                className="shrink-0 rounded-lg border border-red-600 px-3 py-1 text-xs text-red-600 transition-transform active:scale-95 disabled:opacity-50"
              >
                削除
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {target && (
        <ConfirmDialog
          message={`テンプレート「${target.name}」を削除しますか？元に戻せません。`}
          onConfirm={confirmDelete}
          onCancel={() => setTarget(null)}
        />
      )}
    </div>
  );
}
