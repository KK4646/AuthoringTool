import type { LucideIcon } from "lucide-react";
import { FilePenLine, Files, History, LayoutTemplate, Presentation, Building2, Workflow } from "lucide-react";

// タブと空の状態に使うアイコン。見た目のそろったアイコンセット（Lucide）を使う（2026-11-28 ユーザー指示）。
// 選択中は線を少し太くする
type IconProps = { active: boolean; size?: number };

const wrap = (Icon: LucideIcon) =>
  function TabIcon({ active, size = 22 }: IconProps) {
    return <Icon size={size} strokeWidth={active ? 2.2 : 1.7} aria-hidden />;
  };

/** 作成タブ：プレゼン */
export const SlidesIcon = wrap(Presentation);
/** テンプレートタブ */
export const TemplateIcon = wrap(LayoutTemplate);
/** 授業タブ：クライアント（会社の建物） */
export const ClientIcon = wrap(Building2);
/** 履歴タブ */
export const HistoryIcon = wrap(History);
/** 編集タブ */
export const EditIcon = wrap(FilePenLine);
/** 図解の確認（開発用） */
export const DiagramIcon = wrap(Workflow);
/** 資料の確認（開発用） */
export const DeckIcon = wrap(Files);
