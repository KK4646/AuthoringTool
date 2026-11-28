import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CourseManager } from "@/components/CourseManager";
import { listClients } from "@/lib/slides/courses";

export default async function CoursesPage() {
  await requireUser("/courses");
  const supabase = await createClient();
  const clients = await listClients(supabase);

  return (
    <main className="flex w-full flex-col gap-6 px-6 py-6 md:px-10">
      <CourseManager clients={clients} title="授業" />
    </main>
  );
}
