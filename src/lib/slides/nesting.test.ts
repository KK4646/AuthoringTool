import { describe, expect, it } from "vitest";
import { hasNesting, isSub, lineText, nestLines, withLevel } from "./nesting";

describe("nesting", () => {
  it("説明行だけに印を付け、外すと元の文字に戻る", () => {
    expect(withLevel("説明", 1)).toBe("\t説明");
    expect(withLevel("見出し", 0)).toBe("見出し");
    expect(isSub("\t説明")).toBe(true);
    expect(isSub("見出し")).toBe(false);
    expect(lineText("\t説明")).toBe("説明");
    expect(lineText("見出し")).toBe("見出し");
  });

  it("見出し行の下に説明行を並べ、空の行と見出しの無い組は落とす", () => {
    expect(
      nestLines([
        { heading: " A ", details: [" a1 ", "", "a2"] },
        { heading: "", details: ["落ちる"] },
        { heading: "B", details: [] },
      ]),
    ).toEqual(["A", "\ta1", "\ta2", "B"]);
  });

  it("入れ子があるかを調べる", () => {
    expect(hasNesting(["A", "B"])).toBe(false);
    expect(hasNesting(["A", "\tb"])).toBe(true);
  });
});
