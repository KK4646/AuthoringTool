import { describe, expect, it } from "vitest";
import { courseContext, deckDetail, parseCurriculum, summarizeDeck, termSessions, trimPlans } from "./courses";

describe("授業の回", () => {
  const curriculum = [
    { theme: "Pythonの基本", topics: ["print", "変数"], excludes: [] },
    { theme: "条件分岐", topics: ["if", "else"], excludes: ["match文"] },
    { theme: "繰り返し", topics: ["for", "while"], excludes: [] },
  ];

  it("前の回の要約・扱わない内容・次の回の予定を指示に入れる", () => {
    const text = courseContext({
      clientName: "〇〇株式会社",
      course: { name: "プログラミング基礎", language: "Python 3", minutes: 90 },
      term: "second",
      plans: curriculum,
      sessionNo: 2,
      previous: [{ label: "後期第1回", title: "Pythonの基本", summary: "print／変数" }],
    });
    expect(text).toContain("後期第2回");
    expect(text).toContain("後期第1回「Pythonの基本」: print／変数");
    expect(text).toContain("match文");
    expect(text).toContain("後期第3回では「繰り返し」");
  });

  it("最後の回には次の回の予定を入れない", () => {
    const text = courseContext({ clientName: "", course: { name: "x", language: "", minutes: null }, term: "first", plans: curriculum, sessionNo: 3, previous: [] });
    expect(text).not.toContain("第4回");
  });

  it("末尾の空の回だけを落とし、途中の空の回は番号がずれないよう残す", () => {
    const empty = { theme: "", topics: [], excludes: [] };
    const a = { theme: "a", topics: [], excludes: [] };
    expect(trimPlans([empty, a, empty, empty])).toEqual([empty, a]);
  });

  it("期の回数は、入れた回数とタイトルを入れた回の多いほう", () => {
    const plans = [{ theme: "a", topics: [], excludes: [] }, { theme: "b", topics: [], excludes: [] }];
    expect(termSessions({ firstSessions: 15, secondSessions: null, curriculum: plans, curriculumSecond: plans }, "first")).toBe(15);
    expect(termSessions({ firstSessions: 15, secondSessions: null, curriculum: plans, curriculumSecond: plans }, "second")).toBe(2);
  });

  it("要約は中項目と小項目の見出しから作る", () => {
    expect(summarizeDeck([{ heading: "if" }, { heading: "比較", subsections: [{ heading: "==" }, { heading: "<" }] }])).toBe("if／比較（==・<）");
  });

  it("直前の回の中身を、見出しと箇条書きのまま指示に入れる", () => {
    const detail = deckDetail([{ heading: "if文", bullets: ["条件で分ける"], subsections: [{ heading: "else", bullets: ["それ以外"] }] }]);
    expect(detail).toContain("■ if文");
    expect(detail).toContain("▸ else");
    const text = courseContext({ clientName: "", course: { name: "x", language: "", minutes: null }, term: "first", plans: [], sessionNo: 2, previous: [], lastDetail: detail });
    expect(text).toContain("直前の回のスライドの中身");
    expect(text).toContain("- 条件で分ける");
  });

  it("中身が長すぎるときは切る", () => {
    expect(deckDetail([{ heading: "a", bullets: ["x".repeat(100)] }], 20)).toMatch(/以下略/);
  });

  it("形の崩れたカリキュラムは空として読む", () => {
    expect(parseCurriculum("x")).toEqual([]);
    expect(parseCurriculum([{ theme: "a", topics: ["b"] }])).toEqual([{ theme: "a", topics: ["b"], excludes: [] }]);
  });
});
