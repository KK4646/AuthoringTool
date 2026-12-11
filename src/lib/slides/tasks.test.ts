import { describe, expect, it } from "vitest";
import { buildNotebook } from "./notebook";
import { normalizeTask, sectionCodes } from "./tasks";
import type { Deck } from "./types";

describe("まとめ課題", () => {
  const ok = { prompt: "合計を表示", code: "for p in ____①____:\n    t += ____②____", answer: "for p in ps:\n    t += p" };
  it("空欄が1〜3つで答えが完全なら課題にする", () => {
    expect(normalizeTask(ok)).toEqual(ok);
  });
  it("空欄が無い・多すぎる・答えに空欄が残る課題は捨てる", () => {
    expect(normalizeTask({ ...ok, code: "print(1)" })).toBeNull();
    expect(normalizeTask({ ...ok, code: "____①____ ____②____ ____③____ ____④____" })).toBeNull();
    expect(normalizeTask({ ...ok, answer: "x = ____①____" })).toBeNull();
  });
  it("元にするのは、中項目のテストプログラム（実行結果のコードは除く）", () => {
    const s = (layout: "code-only" | "code-top", role: string, code: string) => ({ heading: "小", layout, role, code, bullets: [], sources: [] });
    const section = { heading: "中", bullets: [], sources: [], subsections: [s("code-only", "code", "a=1"), s("code-top", "result", "1")] };
    expect(sectionCodes(section)).toEqual([{ heading: "小", code: "a=1" }]);
  });
  it("ノートは課題ごとに 課題文・空欄つきコード・答え の3セル。課題が無ければ作らない", () => {
    const deck: Deck = { title: "T", subtitle: "", sources: [], sections: [{ heading: "中", bullets: [], sources: [], task: ok }] };
    const nb = buildNotebook(deck) as { cells: { cell_type: string }[]; nbformat: number };
    expect(nb.nbformat).toBe(4);
    expect(nb.cells.map((c) => c.cell_type)).toEqual(["markdown", "markdown", "code", "markdown"]);
    expect(buildNotebook({ ...deck, sections: [{ heading: "中", bullets: [], sources: [] }] })).toBeNull();
  });
});
