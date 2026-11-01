import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { DIAGRAM_BUCKET, diagramItems, diagramPath } from "@/lib/slides/diagram";
import { loadLayout } from "@/lib/slides/layout";
import { parseSections, parseSources } from "@/lib/slides/types";

export type UnusedDiagrams = { paths: string[]; bytes: number };

/**
 * どの履歴の図解からも使われていない図の画像を探す（消しはしない）。記法を直すたびに前の画像が残るため。
 * 本人のフォルダ（`<user_id>/`）の中だけを見る。
 */
export async function findUnusedDiagrams(supabase: SupabaseClient<Database, "slideapp">, userId: string): Promise<UnusedDiagrams> {
  const { data: rows } = await supabase.from("decks").select("title, subtitle, sections, sources");
  const layout = loadLayout();
  const used = new Set<string>();
  for (const row of rows ?? []) {
    const deck = {
      title: row.title,
      subtitle: row.subtitle,
      sections: parseSections(row.sections),
      sources: parseSources(row.sources),
    };
    for (const { code, box } of diagramItems(deck, layout)) used.add(await diagramPath(userId, code, box));
  }

  const { data: files } = await supabase.storage.from(DIAGRAM_BUCKET).list(userId, { limit: 1000 });
  const unused = (files ?? []).filter((f) => f.name.endsWith(".png") && !used.has(`${userId}/${f.name}`));
  return {
    paths: unused.map((f) => `${userId}/${f.name}`),
    bytes: unused.reduce((sum, f) => sum + (Number(f.metadata?.size) || 0), 0),
  };
}
