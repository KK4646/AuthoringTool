import { createClient, getAuthUser } from "@/lib/supabase/server";
import { z } from "zod";
import { FreeSlideSchema, type FreeSlide } from "@/lib/slides/elements";
import { IMAGE_BUCKET } from "@/lib/slides/images";
import { buildPptx, buildPptxFromSlides, type PlacedImages } from "@/lib/slides/pptx";
import { DeckSchema } from "@/lib/slides/types";

// 自由編集で足した画像を Storage から読む（pptx に貼るため）。読めない画像は飛ばす
async function loadPlacedImages(slides: FreeSlide[]): Promise<PlacedImages> {
  const supabase = await createClient();
  const images: PlacedImages = new Map();
  const paths = new Set(slides.flatMap((s) => s.elements.flatMap((el) => (el.type === "image" ? [el.path] : []))));
  await Promise.all(
    [...paths].map(async (path) => {
      const { data } = await supabase.storage.from(IMAGE_BUCKET).download(path);
      if (!data) return;
      const mime = data.type || "image/png";
      images.set(path, `${mime};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`);
    }),
  );
  return images;
}

export async function POST(request: Request) {
  const user = await getAuthUser();
  if (!user) {
    return Response.json({ error: "ログインしてください。" }, { status: 401 });
  }

  const body = await request.json();

  // 自由編集に切り替えたスライド案は { title, slides }、それ以外は今までどおり Deck
  const free = z.object({ title: z.string(), slides: z.array(FreeSlideSchema) }).safeParse(body);
  const parsed = free.success ? null : DeckSchema.safeParse(body);
  if (!free.success && !parsed?.success) {
    return Response.json({ error: "スライドの内容が不正です。" }, { status: 400 });
  }

  const title = free.success ? free.data.title : parsed!.data!.title;
  const buffer = free.success
    ? await buildPptxFromSlides(title, free.data.slides, await loadPlacedImages(free.data.slides))
    : await buildPptx(parsed!.data!);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(title)}.pptx`,
    },
  });
}
