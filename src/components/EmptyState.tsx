import type { ReactNode } from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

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
  const actionClass = buttonVariants({ className: "mt-2 shadow-sm" });
  return (
    <div className="flex flex-col items-center gap-4 px-8 py-16 text-center md:py-20">
      <span className="mb-1 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent)]/10 text-[var(--accent)]">{icon}</span>
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="max-w-sm text-sm leading-relaxed text-[var(--muted)]">{description}</p>}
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
