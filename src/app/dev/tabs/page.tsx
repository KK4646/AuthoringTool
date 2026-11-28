import { notFound } from "next/navigation";
import { BottomTabBar } from "@/components/BottomTabBar";

// 開発用：左のタブ（クライアントタブの子タブ）を見本のデータでログインなしに見て触るページ。本番では出さない
export default function DevTabsPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <div className="flex">
      <BottomTabBar
        subTabs={{
          "/clients": [
            { href: "/clients/c1", label: "〇〇株式会社" },
            { href: "/clients/c2", label: "△△スクール" },
            // 子タブを選んでいる見た目を確かめるため、今いる画面を指す子タブを1つ置く
            { href: "/dev/tabs", label: "今いる画面の見本" },
          ],
        }}
      />
      <main className="p-8 text-sm text-[var(--muted)]">左のタブの確認用</main>
    </div>
  );
}
