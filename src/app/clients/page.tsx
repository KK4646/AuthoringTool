import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ClientList } from "@/components/CourseManager";
import { listClients } from "@/lib/slides/courses";

// クライアントタブの最初の画面：クライアントの一覧の表。開くと、そのクライアントの授業の表（/clients/[id]）
export default async function ClientsPage() {
  await requireUser("/clients");
  const clients = await listClients(await createClient());

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <ClientList clients={clients} />
    </main>
  );
}
