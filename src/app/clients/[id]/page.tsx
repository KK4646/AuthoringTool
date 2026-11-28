import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CourseManager } from "@/components/CourseManager";
import { buttonVariants } from "@/components/ui/button";
import { listClients } from "@/lib/slides/courses";

// クライアント1件の画面：そのクライアントの授業の表
export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/clients/${id}`);
  const client = (await listClients(await createClient())).find((c) => c.id === id);
  if (!client) notFound();

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <Link href="/clients" className={buttonVariants({ variant: "outline", size: "sm", className: "w-fit" })}>
        <ArrowLeft aria-hidden />
        クライアント一覧
      </Link>
      <CourseManager clients={[client]} single />
    </main>
  );
}
