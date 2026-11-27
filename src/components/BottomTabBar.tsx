"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TABS } from "@/lib/tabs";

export type Tab = {
  href: string;
  label: string;
  Icon: (props: { active: boolean; size?: number }) => ReactNode;
  /** 選択中かどうかを自前で決めたいタブだけ書く。省略時は href の前方一致 */
  match?: (pathname: string) => boolean;
  /** 一番よく使う入口として、他より大きく目立つボタンで出す（PCは縦並びの先頭、スマホは1.5倍の幅） */
  primary?: boolean;
};

/**
 * ログイン中のタブ切り替え。スマホでは画面下部のタブバー、
 * PC(md以上)では画面左側の縦並びサイドバーに切り替わる。
 *
 * <button onClick={router.push}> ではなく <Link> を使う。Next.jsのプリフェッチは
 * ビューポートに入った<Link>にしか働かないため、buttonのままだと全タブが
 * ノープリフェッチになる。ほぼ毎回開く記録・一覧・集計は他画面からの遷移で
 * 副次的に温まるが、たまにしか開かないタブだけ体感できるほど遅く出ていた。
 *
 * この部品は全アプリ共通(正本は db-schemas/shared)。どのタブを出すかは
 * 各アプリの src/lib/tabs.ts に書く。
 */
/** footer を渡すと、PC の縦並びサイドバーの一番下に置く（ログアウトなど。スマホのバーには出さない） */
export function BottomTabBar({ footer }: { footer?: ReactNode }) {
  const pathname = usePathname();
  // 目立つタブがあるアプリは、ほかのタブも大きめにして釣り合いを取る
  const big = TABS.some((t) => t.primary);

  function isActive(tab: Tab) {
    if (tab.match) return tab.match(pathname);
    return tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
  }

  return (
    <>
      {/* スマホ: 画面下部のタブバー */}
      <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-center md:hidden">
        <div className="flex w-full max-w-md border-t border-[var(--border)] bg-[var(--background)] pb-[env(safe-area-inset-bottom)]">
          {TABS.map((tab) => {
            const { href, label, Icon } = tab;
            const active = isActive(tab);
            if (tab.primary) {
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`mx-1 my-1.5 flex flex-[1.5] flex-col items-center justify-center gap-0.5 rounded-full bg-[var(--accent)] px-2 py-2 text-xs font-bold whitespace-nowrap text-[var(--accent-foreground)] shadow-sm transition-transform duration-150 ease-out active:scale-95 ${
                    active ? "ring-2 ring-[var(--accent)]/40 ring-offset-2" : ""
                  }`}
                >
                  <Icon active size={26} />
                  {label}
                </Link>
              );
            }
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-1 flex-col items-center gap-1 pb-3 pt-2.5 ${big ? "text-sm" : "text-xs"} transition-[color,transform] duration-150 ease-out active:scale-90 ${
                  active
                    ? "font-semibold text-[var(--accent)]"
                    : "text-[var(--muted)] hover:text-[var(--accent)]"
                }`}
              >
                {/* 選択中を示す上端のバー */}
                <span
                  aria-hidden
                  className={`absolute inset-x-0 top-0 mx-auto h-0.5 w-10 rounded-full transition-colors ${
                    active ? "bg-[var(--accent)]" : "bg-transparent"
                  }`}
                />
                {/* アイコン背景。選択中はアクセント色を薄く敷く */}
                <span
                  className={`flex ${big ? "h-10 w-16" : "h-8 w-14"} items-center justify-center rounded-full transition-colors ${
                    active ? "bg-[var(--accent)]/12" : "bg-transparent"
                  }`}
                >
                  <Icon active={active} size={big ? 30 : 26} />
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* PC: 画面左側5分の1を色の帯にし、その上に文字だけのタブを並べる（slide-app だけの見た目。exceptions.txt） */}
      <nav className="sticky top-0 hidden h-screen w-1/5 shrink-0 flex-col bg-[var(--accent)]/10 pt-20 md:flex">
        {TABS.map((tab) => {
          const { href, label, Icon } = tab;
          const active = isActive(tab);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 px-8 py-4 text-left ${tab.primary ? "mb-3 text-[22px] font-bold" : "text-xl"} whitespace-nowrap transition-colors duration-150 ease-out active:scale-[0.98] ${
                active
                  ? "bg-[var(--accent)]/20 font-semibold text-[var(--accent)]"
                  : "text-[var(--foreground)] hover:bg-[var(--accent)]/15 hover:text-[var(--accent)]"
              }`}
            >
              <Icon active={active} size={tab.primary ? 33 : 30} />
              {label}
            </Link>
          );
        })}
        {footer && <div className="mt-auto px-6 pb-8">{footer}</div>}
      </nav>
    </>
  );
}
