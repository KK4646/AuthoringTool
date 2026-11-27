import { describe, expect, it } from "vitest";
import { courseContext, parseCurriculum, summarizeDeck } from "./courses";

describe("授業の回", () => {
  const curriculum = [
    { theme: "Pythonの基本", topics: ["print", "変数"], excludes: [] },
    { theme: "条件分岐", topics: ["if", "else"], excludes: ["match文"] },
    { theme: "繰り返し", topics: ["for", "while"], excludes: [] },
  ];

  it("前の回の要約・扱わない内容・次の回の予定を指示に入れる", () => {
    const text = courseContext({
      schoolName: "〇〇学園",
      course: { name: "プログラミング基礎", language: "Python 3", minutes: 90, curriculum },
      sessionNo: 2,
      previous: [{ sessionNo: 1, title: "Pythonの基本", summary: "print／変数" }],
    });
    expect(text).toContain("第2回");
    expect(text).toContain("第1回「Pythonの基本」: print／変数");
    expect(text).toContain("match文");
    expect(text).toContain("第3回では「繰り返し」");
  });

  it("最後の回には次の回の予定を入れない", () => {
    const text = courseContext({ schoolName: "", course: { name: "x", language: "", minutes: null, curriculum }, sessionNo: 3, previous: [] });
    expect(text).not.toContain("第4回");
  });

  it("要約は中項目と小項目の見出しから作る", () => {
    expect(summarizeDeck([{ heading: "if" }, { heading: "比較", subsections: [{ heading: "==" }, { heading: "<" }] }])).toBe("if／比較（==・<）");
  });

  it("形の崩れたカリキュラムは空として読む", () => {
    expect(parseCurriculum("x")).toEqual([]);
    expect(parseCurriculum([{ theme: "a", topics: ["b"] }])).toEqual([{ theme: "a", topics: ["b"], excludes: [] }]);
  });
});
