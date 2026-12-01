"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Triangle } from "lucide-react";
import { motion } from "motion/react";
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
// subTabs: タブごとの子タブ（例: クライアントタブの下に、クライアントごとのページ）。PC の縦並びでだけ、開け閉めできる形で出す
export type SubTab = { href: string; label: string };
export function BottomTabBar({ footer, subTabs = {} }: { footer?: ReactNode; subTabs?: Record<string, SubTab[]> }) {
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
      <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-center select-none font-[family-name:var(--font-mplus1)] md:hidden">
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
                  className={`mx-1 my-1.5 flex flex-[1.5] flex-col items-center justify-center gap-0.5 rounded-lg bg-[var(--accent)] px-2 py-2 text-xs font-bold whitespace-nowrap text-[var(--accent-foreground)] shadow-sm transition-transform duration-150 ease-out active:scale-95 ${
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
                className={`relative flex flex-1 flex-col items-center gap-1 pb-3 pt-2.5 ${big ? "text-sm" : "text-xs"} font-bold transition-[color,transform] duration-150 ease-out active:scale-90 ${
                  active
                    ? "text-[var(--accent)]"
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

      {/* PC: 画面左側5分の1を色の帯にし、その上に文字だけのタブを並べる（slide-app だけの見た目。exceptions.txt）
          ブラウザをズームすると帯（5分の1）は細くなり文字は大きくなるので、min-w-max で文字の幅より細くしない。
          縦に収まらないときは帯の中だけスクロールする */}
      <nav className="sticky top-0 hidden h-dvh w-1/5 min-w-max shrink-0 flex-col overflow-y-auto bg-[var(--accent)]/20 pt-20 select-none font-[family-name:var(--font-mplus1)] md:flex">
        {TABS.map((tab) => {
          const { href, label, Icon } = tab;
          const active = isActive(tab);
          const children = subTabs[href];
          if (children) {
            return <TabWithChildren key={href} tab={tab} active={active} items={children} pathname={pathname} />;
          }
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 px-8 py-4 text-left ${tab.primary ? "mb-3 text-[22px]" : "text-xl"} font-bold whitespace-nowrap transition-colors duration-150 ease-out active:scale-[0.98] ${
                active
                  ? "bg-[var(--accent)]/30 text-[var(--accent)]"
                  : "text-[var(--foreground)] hover:bg-[var(--accent)]/25 hover:text-[var(--accent)]"
              }`}
            >
              <Icon active={active} size={tab.primary ? 33 : 30} />
              {label}
            </Link>
          );
        })}
        {footer && <div className="mt-auto pb-8">{footer}</div>}
      </nav>
    </>
  );
}

/**
 * 子タブを持つタブ（PC の縦並び）。右の山形のボタンで子タブを開け閉めする。そのタブの画面にいるときは最初から開く。
 * 子タブを押すと、その子のページ（例: クライアント別のページ）へ直接行く
 */
function TabWithChildren({ tab, active, items, pathname }: { tab: Tab; active: boolean; items: SubTab[]; pathname: string }) {
  const { href, label, Icon } = tab;
  const [open, setOpen] = useState(active);
  return (
    <div>
      {/* 親の行の背景色は、親の画面（一覧）にいるときだけ。子タブを選んでいるときは背景を付けず、文字の色だけで
          どのタブの中にいるかを示す（子と親の両方が帯になると不自然なため） */}
      <div
        className={`flex items-center text-xl font-bold transition-colors duration-150 ${
          pathname === href
            ? "bg-[var(--accent)]/30 text-[var(--accent)]"
            : active
              ? "text-[var(--accent)] hover:bg-[var(--accent)]/15"
              : "text-[var(--foreground)] hover:bg-[var(--accent)]/15"
        }`}
      >
        <Link
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className="flex flex-1 items-center gap-3 py-4 pl-8 text-left whitespace-nowrap transition-colors duration-150 hover:text-[var(--accent)] active:scale-[0.98]"
        >
          <Icon active={active} size={30} />
          {label}
        </Link>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? `${label}の一覧を閉じる` : `${label}の一覧を開く`}
            className="mr-4 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-150 hover:bg-[var(--accent)]/20 active:scale-90"
          >
            {/* 塗りつぶしの三角形。開いているときは下向き、閉じているときは右向き */}
            <Triangle size={12} fill="currentColor" aria-hidden className={`transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${open ? "rotate-180" : "rotate-90"}`} />
          </button>
        )}
      </div>
      <motion.div
        initial={false}
        animate={open ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden"
        inert={!open}
      >
        {items.map((item) => {
          const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current ? "page" : undefined}
              // 子タブの背景色は、左のタブの端から端までではなく、子タブの文字の範囲（左右を空けた角丸の帯）だけに付ける
              className={`mr-4 ml-[4.25rem] block truncate rounded-md px-3 py-2 text-base transition-colors duration-150 active:scale-[0.98] ${
                current
                  ? "bg-[var(--accent)]/25 font-semibold text-[var(--accent)]"
                  : "text-[var(--foreground)] hover:bg-[var(--accent)]/15 hover:text-[var(--accent)]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </motion.div>
    </div>
  );
}
