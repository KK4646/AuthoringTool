import type { ReactNode } from "react";
import Link from "next/link";

/**
 * データが無いときの表示。アイコン・一言・次にとる行動のボタンを出す
 * （「ありません」の1行だけだと寂しく、次に何をすればよいか分からないため）
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; href?: string; onClick?: () => void };
}) {
  const actionClass =
    "rounded-lg bg-[var(--accent)] px-5 py-2 text-sm text-[var(--accent-foreground)] shadow-sm transition-[transform,filter] duration-150 hover:brightness-110 active:scale-95";
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">{icon}</span>
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="max-w-sm text-sm text-[var(--muted)]">{description}</p>}
      {action &&
        (action.href ? (
          <Link href={action.href} className={actionClass}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className={actionClass}>
            {action.label}
          </button>
        ))}
    </div>
  );
}
