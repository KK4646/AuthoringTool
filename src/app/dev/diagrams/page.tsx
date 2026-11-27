import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { DiagramGallery } from "@/components/DiagramGallery";

// 開発用：図解の見た目を、API を使わずに確認するページ。本番では出さない
export default async function DevDiagramsPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  await requireUser("/dev/diagrams");

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <h1 className="text-2xl font-bold tracking-tight">図解の確認（開発用）</h1>
      <DiagramGallery />
    </main>
  );
}
