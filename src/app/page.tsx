import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DeckForm } from "@/components/DeckForm";
import { loadLayout } from "@/lib/slides/layout";
import { listTemplates } from "@/lib/slides/templates";
import { listClientSummaries } from "@/lib/slides/courses";

export default async function HomePage() {
  await requireUser("/");
  const supabase = await createClient();
  const [templates, clients] = await Promise.all([listTemplates(supabase), listClientSummaries(supabase)]);

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">スライドを作る</h1>
      </header>
      <DeckForm templates={templates} clients={clients} layout={loadLayout()} />

      {/* スマホはタブバーにログアウトが無いので、ここに置く。PC は左のタブの一番下 */}
      <form action="/auth/signout" method="post" className="md:hidden">
        <button className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm transition-transform active:scale-95">
          ログアウト
        </button>
      </form>
    </main>
  );
}
