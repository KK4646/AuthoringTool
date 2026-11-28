import type { Tab } from "@/components/BottomTabBar";
import { DeckIcon, EditIcon, HistoryIcon, ClientIcon, SlidesIcon, TemplateIcon } from "@/components/TabIcons";

/** このアプリのタブ一覧。見た目と動きは共通の BottomTabBar が持つ */
const BASE_TABS: Tab[] = [
  { href: "/", label: "スライドを作成", Icon: SlidesIcon, primary: true },
  { href: "/decks", label: "履歴", Icon: HistoryIcon },
  { href: "/edit", label: "編集", Icon: EditIcon },
  { href: "/clients", label: "クライアント", Icon: ClientIcon },
  { href: "/templates", label: "テンプレート", Icon: TemplateIcon },
];

// 開発中だけ出す確認用のタブ（API を使わずに、資料全体の見た目を確かめるページ）。本番には出さない
const DEV_TABS: Tab[] = [
  { href: "/dev/deck", label: "資料の確認", Icon: DeckIcon },
];

export const TABS: Tab[] = process.env.NODE_ENV === "development" ? [...BASE_TABS, ...DEV_TABS] : BASE_TABS;
