"use client";

import { useState } from "react";
import { SlidePreview } from "@/components/SlidePreview";
import { downloadFreePptx } from "@/lib/slides/download";
import { toRenderedSlides, type FreeSlide } from "@/lib/slides/elements";

// 自由編集に切り替えた資料の、見るだけの表示（履歴の詳細）
export function FreeSlidesView({ title, slides }: { title: string; slides: FreeSlide[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rendered = toRenderedSlides(slides);

  async function download() {
    setBusy(true);
    setError("");
    try {
      await downloadFreePptx(title, slides);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={download}
          disabled={busy}
          className="w-fit rounded-full bg-[var(--accent)] px-5 py-2 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
        >
          {busy ? "作成中…" : "pptxをダウンロード"}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
      <ol className="flex flex-col gap-6">
        {rendered.map((slide, i) => (
          <li key={slides[i].id} className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{i + 1}</span>
            <SlidePreview slide={slide} />
          </li>
        ))}
      </ol>
    </>
  );
}
