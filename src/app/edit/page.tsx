import { redirect } from "next/navigation";

// 編集タブは履歴タブにまとめた（ユーザーの指示、2026-12-01）。前のアドレス /edit で来たときは履歴へ移す。
// 1件ずつの編集画面（/edit/[id]）はそのまま使う
export default function EditListPage() {
  redirect("/decks");
}
