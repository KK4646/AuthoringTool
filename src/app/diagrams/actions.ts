"use server";

import { requireUser } from "@/lib/auth";
import { findUnusedDiagrams } from "@/lib/slides/diagramCleanup";
import { DIAGRAM_BUCKET } from "@/lib/slides/diagram";
import { createClient } from "@/lib/supabase/server";

// 使われていない図の画像の数と大きさを調べる（消さない）
export async function previewDiagramCleanupAction(): Promise<{ count: number; bytes: number; error?: string }> {
  const user = await requireUser();
  const { paths, bytes } = await findUnusedDiagrams(await createClient(), user.id);
  return { count: paths.length, bytes };
}

// 使われていない図の画像を消す。確認の後に呼ぶ。消す対象はここで調べ直す（確認から時間が空いても、使われている画像を消さないため）
export async function runDiagramCleanupAction(): Promise<{ deleted: number; error?: string }> {
  const user = await requireUser();
  const supabase = await createClient();
  const { paths } = await findUnusedDiagrams(supabase, user.id);
  if (paths.length === 0) return { deleted: 0 };
  const { error } = await supabase.storage.from(DIAGRAM_BUCKET).remove(paths);
  if (error) return { deleted: 0, error: "図の画像の削除に失敗しました。" };
  return { deleted: paths.length };
}
