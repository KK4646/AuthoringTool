import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CourseManager } from "@/components/CourseManager";
import { listClients } from "@/lib/slides/courses";

// クライアント1件の画面：そのクライアントの授業の表
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/clients/${id}`);
  const client = (await listClients(await createClient())).find((c) => c.id === id);
  if (!client) notFound();

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      {/* 戻るのは文字のリンクでよい（ユーザーの指示、2026-11-28。押せるものはボタンの見た目、の例外） */}
      <Link
        href="/clients"
        className="inline-flex w-fit items-center gap-1 text-sm text-[var(--accent)] underline-offset-4 hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        クライアント一覧
      </Link>
      <CourseManager clients={[client]} single />
    </main>
  );
}
