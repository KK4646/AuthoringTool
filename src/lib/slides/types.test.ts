import { describe, expect, it } from "vitest";
import {
  countContentSlides,
  allSources,
  DeckSchema,
  parseSections,
  parseSources,
  ResearchRequestSchema,
} from "./types";

const outline = (heading: string, subheadings: string[] = []) => ({ heading, subheadings });

describe("ResearchRequestSchema", () => {
  it("タイトルが空なら弾く", () => {
    const r = ResearchRequestSchema.safeParse({ title: "  ", sections: [outline("a")] });
    expect(r.success).toBe(false);
  });

  it("中項目が0個（空欄だけを含む）なら弾く", () => {
    expect(ResearchRequestSchema.safeParse({ title: "t", sections: [] }).success).toBe(false);
    const blank = ResearchRequestSchema.safeParse({ title: "t", sections: [outline(" ", ["x"])] });
    expect(blank.success).toBe(false);
  });

  it("中項目の数に上限は無い", () => {
    const sections = Array.from({ length: 50 }, (_, i) => outline(`項目${i}`));
    expect(ResearchRequestSchema.safeParse({ title: "t", sections }).success).toBe(true);
  });

  it("サブタイトル・小項目は省略でき、前後の空白と空欄の小項目は落とす", () => {
    const r = ResearchRequestSchema.parse({
      title: " テーマ ",
      sections: [{ heading: " A " }, outline("B", [" B1 ", "", " "])],
    });
    expect(r).toEqual({
      title: "テーマ",
      subtitle: "",
      target: "",
      urls: [],
      sections: [outline("A"), outline("B", ["B1"])],
    });
  });

  it("ターゲットとURLは任意。URLの形が違うか6つ以上は断る", () => {
    const base = { title: "t", sections: [outline("A")] };
    const ok = ResearchRequestSchema.parse({ ...base, target: " 初心者 ", urls: ["https://example.com/a"] });
    expect(ok.target).toBe("初心者");
    expect(ResearchRequestSchema.safeParse({ ...base, urls: ["example.com"] }).success).toBe(false);
    const six = Array.from({ length: 6 }, (_, i) => `https://example.com/${i}`);
    expect(ResearchRequestSchema.safeParse({ ...base, urls: six }).success).toBe(false);
  });

  it("小項目の数・本文スライドの合計に上限は無い", () => {
    const subs = Array.from({ length: 20 }, (_, i) => `小${i}`);
    const sections = Array.from({ length: 5 }, (_, i) => outline(`中${i}`, subs));
    expect(ResearchRequestSchema.safeParse({ title: "t", sections }).success).toBe(true);
  });
});

describe("countContentSlides", () => {
  it("小項目が無ければ1枚、あれば小項目の数", () => {
    expect(countContentSlides([outline("A"), outline("B", ["1", "2", "3"])])).toBe(4);
  });
});

describe("parseSections", () => {
  it("正しい形ならそのまま読む", () => {
    const sections = [{ heading: "h", bullets: ["b"], sources: [{ title: "t", url: "u" }] }];
    expect(parseSections(sections)).toEqual(sections);
  });

  it("小項目の無い古い履歴も、小項目のある新しい形も読める", () => {
    const old = [{ heading: "h", bullets: ["b"], sources: [] }];
    expect(parseSections(old)).toEqual(old);
    const withSubs = [
      { heading: "h", bullets: [], sources: [], subsections: [{ heading: "s", bullets: ["b"], sources: [] }] },
    ];
    expect(parseSections(withSubs)).toEqual(withSubs);
  });

  it("形が崩れていたら空にする", () => {
    expect(parseSections([{ heading: 1 }])).toEqual([]);
    expect(parseSections(null)).toEqual([]);
  });
});

describe("parseSources", () => {
  it("出典の配列はそのまま読み、形が崩れていたら空にする", () => {
    const sources = [{ title: "t", url: "https://example.com" }];
    expect(parseSources(sources)).toEqual(sources);
    expect(parseSources([{ title: "t" }])).toEqual([]);
    expect(parseSources(null)).toEqual([]);
  });
});

describe("allSources", () => {
  const src = (i: number) => ({ title: `出典${i}`, url: `https://example.com/${i}` });

  it("全体の出典を先に、古い履歴の中項目・小項目の出典を後に並べ、URL の重複を除く", () => {
    const deck = DeckSchema.parse({
      title: "t",
      subtitle: "",
      sources: [src(1), src(2)],
      sections: [
        { heading: "A", bullets: [], sources: [src(2), src(3)] },
        {
          heading: "B",
          bullets: [],
          sources: [],
          subsections: [{ heading: "B1", bullets: [], sources: [src(4), src(1)] }],
        },
      ],
    });
    expect(allSources(deck)).toEqual([src(1), src(2), src(3), src(4)]);
  });

  it("同じ URL の出典は、使ったスライドの見出しを合わせる", () => {
    const deck = DeckSchema.parse({
      title: "t",
      subtitle: "",
      sources: [{ ...src(1), usedIn: ["A"] }, { ...src(1), usedIn: ["A", "B"] }, src(2)],
      sections: [],
    });
    expect(allSources(deck)).toEqual([{ ...src(1), usedIn: ["A", "B"] }, src(2)]);
  });

  it("sources の無い古い形も読める", () => {
    const deck = DeckSchema.parse({ title: "t", subtitle: "", sections: [] });
    expect(deck.sources).toEqual([]);
    expect(allSources(deck)).toEqual([]);
  });
});

describe("本文スライドの置き方", () => {
  it("置き方と置き方ごとの項目を読み、知らない置き方は無いもの（1つのコンテンツ）として読む", () => {
    const two = { heading: "A", layout: "two-content", bullets: ["l"], right: ["r"], sources: [] };
    expect(parseSections([two])).toEqual([two]);
    const unknown = parseSections([{ heading: "A", layout: "future", bullets: [], sources: [] }]);
    expect(unknown).toHaveLength(1);
    expect(unknown[0].layout).toBeUndefined();
  });
});
