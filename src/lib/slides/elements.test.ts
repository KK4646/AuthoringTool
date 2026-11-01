import { describe, expect, it } from "vitest";
import { SAMPLE_DECK } from "./download";
import { deckToFreeSlides, parseFreeSlides, toRenderedSlides } from "./elements";
import { loadLayout } from "./layout";
import { buildPptx, buildPptxFromSlides } from "./pptx";
import { renderDeck } from "./render";

const layout = loadLayout();

describe("自由編集用のスライド", () => {
  it("sections から作って描画の形に戻すと、今のプレビュー・pptx の描画と同じになる", () => {
    const rendered = renderDeck(SAMPLE_DECK, layout);
    const back = toRenderedSlides(deckToFreeSlides(SAMPLE_DECK, layout));
    // source（どの中項目か）は sections を直すための印なので、自由編集用には持たない
    expect(back).toEqual(
      rendered.map((slide) => {
        const copy = { ...slide };
        delete copy.source;
        return copy;
      }),
    );
  });

  it("保存した形（JSON）を通しても読め、壊れた形は null になる", () => {
    const slides = deckToFreeSlides(SAMPLE_DECK, layout);
    expect(parseFreeSlides(JSON.parse(JSON.stringify(slides)))).toEqual(slides);
    expect(parseFreeSlides([{ id: "x" }])).toBeNull();
    expect(parseFreeSlides("x")).toBeNull();
  });

  it("要素の id はスライド内で重複しない", () => {
    const ids = deckToFreeSlides(SAMPLE_DECK, layout).flatMap((s) => s.elements.map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("要素から作った pptx は、sections から作った pptx と同じスライド数になる", async () => {
    const slideFiles = (b: Buffer) => new Set(b.toString("latin1").match(/ppt\/slides\/slide\d+\.xml/g) ?? []).size;
    const direct = await buildPptx(SAMPLE_DECK);
    const viaElements = await buildPptxFromSlides(SAMPLE_DECK.title, deckToFreeSlides(SAMPLE_DECK, layout));
    expect(slideFiles(viaElements)).toBe(slideFiles(direct));
  });
});
