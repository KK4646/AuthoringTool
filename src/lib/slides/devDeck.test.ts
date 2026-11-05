import { describe, expect, it } from "vitest";
import { canDrawDiagram } from "@/lib/diagram/render";
import { diagramItems } from "@/lib/slides/diagram";
import { DEV_DECK } from "@/lib/slides/devDeck";
import { loadLayout } from "@/lib/slides/layout";
import { buildPptx } from "@/lib/slides/pptx";
import { renderDeck } from "@/lib/slides/render";
import { SLIDE_LAYOUTS } from "@/lib/slides/types";

describe("開発用の固定資料（API を使わずに資料全体を確かめる）", () => {
  const layout = loadLayout();

  it("本文の置き方を、タイトルのみ・表題なし・2段・比較・吹き出しなど一部を除いて一通り使っている", () => {
    const used = new Set(DEV_DECK.sections.flatMap((s) => [s.layout, ...(s.subsections ?? []).map((x) => x.layout)]));
    for (const key of ["content", "code", "diagram", "diagram-full", "content-diagram", "content-code-diagram"] as const) {
      expect(used.has(key), key).toBe(true);
      expect(SLIDE_LAYOUTS).toContain(key);
    }
  });

  it("すべての図が、置かれる枠の大きさで描ける", () => {
    const items = diagramItems(DEV_DECK, layout);
    expect(items.length).toBeGreaterThanOrEqual(10);
    for (const { code, box } of items) {
      expect(canDrawDiagram(code, [[box.w * 100, box.h * 100]]), code.slice(0, 40)).toBe(true);
    }
  });

  it("pptx まで作れて、スライドが表紙・目次・区切り・本文・出典の数だけできる", async () => {
    const slides = renderDeck(DEV_DECK, layout);
    const buffer = await buildPptx(DEV_DECK);
    const count = new Set(buffer.toString("latin1").match(/ppt\/slides\/slide\d+\.xml/g) ?? []).size;
    expect(count).toBe(slides.length);
  });
});
