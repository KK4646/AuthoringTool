"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listCoursesOf, trimPlans, MAX_NAME, SaveCourseSchema, type Course, type SaveCourse } from "@/lib/slides/courses";

// クライアント・授業の保存と削除。入力の誤りは例外ではなく { error } で返し、画面にそのまま出す

const ClientNameSchema = z
  .string()
  .trim()
  .min(1, "クライアント名を入力してください")
  .max(MAX_NAME, `クライアント名は${MAX_NAME}文字までにしてください`);

function done() {
  // 一覧・クライアントごとの画面に加えて、左のタブの子タブ（クライアント名）も描き直す
  revalidatePath("/", "layout");
  revalidatePath("/");
}

/** クライアントを足す（id があれば名前を変える） */
export async function saveClientAction(name: string, id?: string): Promise<{ error?: string }> {
  const parsed = ClientNameSchema.safeParse(name);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await requireUser();
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("clients").update({ name: parsed.data }).eq("id", id)
    : await supabase.from("clients").insert({ name: parsed.data });
  if (error) return { error: error.code === "23505" ? "同じ名前のクライアントがあります。" : "クライアントの保存に失敗しました。" };
  done();
  return {};
}

/** クライアントを消す。授業も一緒に消える（作った資料は履歴に残る） */
export async function deleteClientAction(id: string): Promise<{ error?: string }> {
  await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) return { error: "クライアントの削除に失敗しました。" };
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
    client_id: c.clientId,
    name: c.name,
    language: c.language,
    first_term_sessions: c.firstSessions,
    second_term_sessions: c.secondSessions,
    minutes: c.minutes,
    template_id: c.templateId,
    // 配列の順番が第何回かなので、途中の空の回は残し、末尾の空の回だけを落とす
    curriculum: trimPlans(c.curriculum),
    curriculum_second: trimPlans(c.curriculumSecond),
  };
  const { error } = c.id
    ? await supabase.from("courses").update(row).eq("id", c.id)
    : await supabase.from("courses").insert(row);
  if (error) return { error: error.code === "23505" ? "このクライアントに同じ名前の授業があります。" : "授業の保存に失敗しました。" };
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

/** 作成画面で、クライアントを開いたときにその授業を読む */
export async function listCoursesAction(clientId: string): Promise<Course[]> {
  await requireUser();
  return listCoursesOf(await createClient(), clientId);
}
