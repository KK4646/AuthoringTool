import type { Tab } from "@/components/BottomTabBar";
import { DeckIcon, HistoryIcon, ClientIcon, SlidesIcon, TemplateIcon } from "@/components/TabIcons";

/** このアプリのタブ一覧。見た目と動きは共通の BottomTabBar が持つ */
const BASE_TABS: Tab[] = [
  { href: "/", label: "スライドを作成", Icon: SlidesIcon, primary: true },
  // 履歴と編集のタブは1つにまとめた（ユーザーの指示、2026-12-01）。履歴の各行に「開く」「直す」があるので、
  // 編集の画面（/edit/[id]）にいるときも履歴のタブを選択中にする
  { href: "/decks", label: "履歴", Icon: HistoryIcon, match: (p) => p.startsWith("/decks") || p.startsWith("/edit") },
  { href: "/clients", label: "学校", Icon: ClientIcon },
  { href: "/templates", label: "テンプレート", Icon: TemplateIcon },
];

// 開発中だけ出す確認用のタブ（API を使わずに、資料全体の見た目を確かめるページ）。本番には出さない
const DEV_TABS: Tab[] = [
  { href: "/dev/deck", label: "資料の確認", Icon: DeckIcon },
];

export const TABS: Tab[] = process.env.NODE_ENV === "development" ? [...BASE_TABS, ...DEV_TABS] : BASE_TABS;
