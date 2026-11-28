import { notFound } from "next/navigation";
import { OutlinePreview } from "@/components/OutlinePreview";

// 開発用：構成の入力欄（OutlineEditor）だけを、ログインなしで見て触るページ。本番では出さない
export default function DevOutlinePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="mx-auto max-w-3xl p-6">
      <OutlinePreview />
    </main>
  );
}
