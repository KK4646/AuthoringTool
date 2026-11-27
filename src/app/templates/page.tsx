import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TemplateList } from "@/components/TemplateList";
import { listTemplates } from "@/lib/slides/templates";

export default async function TemplatesPage() {
  await requireUser("/templates");
  const templates = await listTemplates(await createClient());

  return (
    <main className="flex w-full flex-col gap-6 px-10 py-6 md:px-32">
      <h1 className="text-xl font-bold">テンプレート</h1>
      <TemplateList templates={templates} />
    </main>
  );
}
