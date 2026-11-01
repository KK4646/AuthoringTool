import { describe, expect, it } from "vitest";
import { canMove, canRemove, duplicateSlide, moveSlide, removeSlide } from "./structure";
import type { Section } from "./types";

const slide = (heading: string) => ({ heading, bullets: [], sources: [] });
const plain = (heading: string): Section => slide(heading);
const withSubs = (heading: string, subs: string[]): Section => ({ ...slide(heading), subsections: subs.map(slide) });
const headings = (sections: Section[]) =>
  sections.map((s) => (s.subsections ? `${s.heading}[${s.subsections.map((x) => x.heading).join(",")}]` : s.heading));

describe("structure", () => {
  it("小項目は同じ中項目の中だけで入れ替える", () => {
    const sections = [withSubs("A", ["a1", "a2"]), withSubs("B", ["b1"])];
    expect(headings(moveSlide(sections, { i: 0, j: 0 }, 1))).toEqual(["A[a2,a1]", "B[b1]"]);
    expect(canMove(sections, { i: 0, j: 1 }, 1)).toBe(false);
    expect(moveSlide(sections, { i: 0, j: 0 }, -1)).toBe(sections);
  });

  it("小項目のない中項目は中項目どうしで入れ替える", () => {
    const sections = [plain("A"), plain("B"), plain("C")];
    expect(headings(moveSlide(sections, { i: 2 }, -1))).toEqual(["A", "C", "B"]);
  });

  it("複製は直後に同じ内容を入れ、元とは別のオブジェクトにする", () => {
    const sections = [withSubs("A", ["a1", "a2"]), plain("B")];
    const next = duplicateSlide(sections, { i: 0, j: 0 });
    expect(headings(next)).toEqual(["A[a1,a1,a2]", "B"]);
    expect(next[0].subsections![0]).not.toBe(next[0].subsections![1]);
    expect(headings(duplicateSlide(sections, { i: 1 }))).toEqual(["A[a1,a2]", "B", "B"]);
  });

  it("削除は小項目だけを消し、最後の小項目なら中項目ごと消す", () => {
    const sections = [withSubs("A", ["a1", "a2"]), withSubs("B", ["b1"]), plain("C")];
    expect(headings(removeSlide(sections, { i: 0, j: 1 }))).toEqual(["A[a1]", "B[b1]", "C"]);
    expect(headings(removeSlide(sections, { i: 1, j: 0 }))).toEqual(["A[a1,a2]", "C"]);
    expect(headings(removeSlide(sections, { i: 2 }))).toEqual(["A[a1,a2]", "B[b1]"]);
  });

  it("本文スライドが1枚しか無いときは消せない", () => {
    const sections = [plain("A")];
    expect(canRemove(sections)).toBe(false);
    expect(removeSlide(sections, { i: 0 })).toBe(sections);
    expect(canRemove([withSubs("A", ["a1", "a2"])])).toBe(true);
  });
});
