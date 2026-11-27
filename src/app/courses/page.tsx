import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CourseManager } from "@/components/CourseManager";
import { listSchools } from "@/lib/slides/courses";
import { listTemplates } from "@/lib/slides/templates";

export default async function CoursesPage() {
  await requireUser("/courses");
  const supabase = await createClient();
  const [schools, templates] = await Promise.all([listSchools(supabase), listTemplates(supabase)]);

  return (
    <main className="flex w-full flex-col gap-6 px-10 py-6 md:px-32">
      <h1 className="text-xl font-bold">授業</h1>
      <CourseManager schools={schools} templates={templates.map((t) => ({ id: t.id, name: t.name }))} />
    </main>
  );
}
