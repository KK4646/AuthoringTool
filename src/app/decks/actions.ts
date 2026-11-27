"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { FreeSlideSchema, type FreeSlide } from "@/lib/slides/elements";
import { SectionSchema, SourceSchema, type Section, type Source } from "@/lib/slides/types";

export async function deleteDeckAction(id: string) {
  await requireUser();
  const supabase = await createClient();

  const { error } = await supabase.from("decks").delete().eq("id", id);
  if (error) throw new Error("履歴の削除に失敗しました");
  revalidatePath("/decks");
}

/** 履歴を何件かまとめて削除する（履歴の一覧の一括削除） */
export async function deleteDecksAction(ids: string[]) {
  await requireUser();
  const parsed = z.array(z.string().uuid()).min(1).safeParse(ids);
  if (!parsed.success) throw new Error("削除する履歴を選んでください");
  const supabase = await createClient();

  const { error } = await supabase.from("decks").delete().in("id", parsed.data);
  if (error) throw new Error("履歴の削除に失敗しました");
  revalidatePath("/decks");
}

/**
 * 履歴のスライド内容（中項目・小項目の置き方と中身）を保存し直す。詳細画面で置き方を変えたときに使う。
 * 失敗は例外ではなく { error } で返し、画面にそのまま出す。
 */
export async function updateDeckSectionsAction(
  id: string,
  sections: Section[],
  sources?: Source[],
): Promise<{ error?: string }> {
  const parsed = z.array(SectionSchema).safeParse(sections);
  if (!parsed.success) return { error: "スライドの内容が不正です。" };
  // 出典も一緒に直すときだけ（スライドを作り直したとき）。渡さなければ今の出典のまま
  const parsedSources = sources === undefined ? undefined : z.array(SourceSchema).safeParse(sources);
  if (parsedSources && !parsedSources.success) return { error: "出典の内容が不正です。" };

  await requireUser();
  const supabase = await createClient();

  const { error } = await supabase.from("decks").update({ sections: parsed.data, ...(parsedSources?.success ? { sources: parsedSources.data } : {}) }).eq("id", id);
  if (error) return { error: "置き方の保存に失敗しました。" };
  revalidatePath(`/decks/${id}`);
  revalidatePath(`/edit/${id}`);
  return {};
}

/**
 * 自由編集用のスライドを保存する（切り替えるときの最初の保存も、編集のたびの保存もこれ）。
 * 失敗は例外ではなく { error } で返し、画面にそのまま出す。
 */
export async function saveFreeSlidesAction(id: string, slides: FreeSlide[]): Promise<{ error?: string }> {
  const parsed = z.array(FreeSlideSchema).safeParse(slides);
  if (!parsed.success) return { error: "スライドの内容が不正です。" };

  await requireUser();
  const supabase = await createClient();

  const { error } = await supabase.from("decks").update({ slides: parsed.data }).eq("id", id);
  if (error) return { error: "スライドの保存に失敗しました。" };
  // 編集中は画面が自分の状態を持っているので、ここで再取得させない（revalidatePath は切り替え時の画面更新で足りる）
  return {};
}
