import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TemplateList } from "@/components/TemplateList";
import { listTemplates } from "@/lib/slides/templates";

export default async function TemplatesPage() {
  await requireUser("/templates");
  const templates = await listTemplates(await createClient());

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <h1 className="text-2xl font-bold tracking-tight">テンプレート</h1>
      <TemplateList templates={templates} />
    </main>
  );
}
