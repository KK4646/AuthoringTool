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

      {/* PC: メインコンテンツの左側に並ぶ縦並びサイドバー(区切り線なし、画面最左には固定しない) */}
      <nav className={`sticky top-0 hidden h-screen shrink-0 flex-col gap-1 p-4 md:flex ${big ? "w-72 pt-20" : "w-56 pt-8"}`}>
        {TABS.map((tab) => {
          const { href, label, Icon } = tab;
          const active = isActive(tab);
          if (tab.primary) {
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`mb-3 flex items-center gap-3 rounded-full bg-[var(--accent)] px-4 py-4 text-left text-[22px] font-bold whitespace-nowrap text-[var(--accent-foreground)] shadow-sm transition-transform duration-150 ease-out hover:brightness-95 active:scale-95 ${
                  active ? "ring-2 ring-[var(--accent)]/40 ring-offset-2" : ""
                }`}
              >
                <Icon active size={33} />
                {label}
              </Link>
            );
          }
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-full px-4 ${big ? "py-4 text-xl" : "py-2.5 text-[15px]"} text-left transition-colors duration-150 ease-out ${
                active
                  ? "bg-[var(--accent)]/12 font-semibold text-[var(--accent)]"
                  : "text-[var(--muted)] hover:bg-[var(--accent)]/8 hover:text-[var(--accent)]"
              }`}
            >
              <Icon active={active} size={big ? 30 : 22} />
              {label}
            </Link>
          );
        })}
        {footer && <div className="mt-auto pb-4">{footer}</div>}
      </nav>
    </>
  );
}
