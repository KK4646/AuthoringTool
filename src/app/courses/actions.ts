"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MAX_NAME, SaveCourseSchema, type SaveCourse } from "@/lib/slides/courses";

// 学校法人・授業の保存と削除。入力の誤りは例外ではなく { error } で返し、画面にそのまま出す

const SchoolNameSchema = z
  .string()
  .trim()
  .min(1, "学校法人名を入力してください")
  .max(MAX_NAME, `学校法人名は${MAX_NAME}文字までにしてください`);

function done() {
  revalidatePath("/courses");
  revalidatePath("/");
}

/** 学校法人を足す（id があれば名前を変える） */
export async function saveSchoolAction(name: string, id?: string): Promise<{ error?: string }> {
  const parsed = SchoolNameSchema.safeParse(name);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await requireUser();
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("schools").update({ name: parsed.data }).eq("id", id)
    : await supabase.from("schools").insert({ name: parsed.data });
  if (error) return { error: error.code === "23505" ? "同じ名前の学校法人があります。" : "学校法人の保存に失敗しました。" };
  done();
  return {};
}

/** 学校法人を消す。授業も一緒に消える（作った資料は履歴に残る） */
export async function deleteSchoolAction(id: string): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("schools").delete().eq("id", id);
  if (error) return { error: "学校法人の削除に失敗しました。" };
  done();
  return {};
}

/** 授業を足す・直す */
export async function saveCourseAction(input: SaveCourse): Promise<{ error?: string }> {
  const parsed = SaveCourseSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await requireUser();
  const supabase = await createClient();
  const c = parsed.data;
  const row = {
    school_id: c.schoolId,
    name: c.name,
    language: c.language,
    total_sessions: c.totalSessions,
    minutes: c.minutes,
    template_id: c.templateId,
    // 空の行（テーマも内容も無い回）は保存しない
    curriculum: c.curriculum.filter((p) => p.theme || p.topics.length > 0),
  };
  const { error } = c.id
    ? await supabase.from("courses").update(row).eq("id", c.id)
    : await supabase.from("courses").insert(row);
  if (error) return { error: error.code === "23505" ? "この学校法人に同じ名前の授業があります。" : "授業の保存に失敗しました。" };
  done();
  return {};
}

/** 授業を消す（作った資料は履歴に残り、授業とのつながりだけ外れる） */
export async function deleteCourseAction(id: string): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("courses").delete().eq("id", id);
  if (error) return { error: "授業の削除に失敗しました。" };
  done();
  return {};
}
