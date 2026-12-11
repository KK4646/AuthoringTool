import { describe, expect, it } from "vitest";
import { parseSections } from "@/lib/slides/types";
import { paragraphGap } from "./nesting";
import { assembleSections, attributeSources, listSlideTopics, normalizeSlide, splitNested, stripPeriod } from "./research";

const outline = (heading: string, subheadings: string[] = []) => ({ heading, subheadings });

describe("listSlideTopics", () => {
  it("小項目があれば小項目ごとに5枚（概要→コード→解説→実行結果→補足）、無ければ中項目1枚", () => {
    const topics = listSlideTopics([outline("A"), outline("B", ["B1"])]);
    expect(topics.map((t) => t.heading)).toEqual(["A", "B1", "B1", "B1", "B1", "B1"]);
    expect(topics[1].topic).toContain("1/5枚目（プログラムの要件");
    expect(topics[2].topic).toContain("ソースコード");
    expect(topics[3].topic).toContain("解説");
    expect(topics[4].topic).toContain("実行結果");
    expect(topics[5].topic).toContain("補足");
    expect(topics[5].role).toBe("supplement");
    // 省いてよいのは豆知識だけ
    expect(topics.map((t) => !!t.optional)).toEqual([false, false, false, false, false, true]);
  });

  it("1枚ずつにしたとき（1枚だけ作り直すとき）は、小項目ごとに1枚", () => {
    expect(listSlideTopics([outline("A"), outline("B", ["B1", "B2"]), outline("C")], 1)).toEqual([
      { topic: "中項目「A」", heading: "A" },
      { topic: "中項目「B」の小項目「B1」", heading: "B1" },
      { topic: "中項目「B」の小項目「B2」", heading: "B2" },
      { topic: "中項目「C」", heading: "C" },
    ]);
  });
});

describe("assembleSections", () => {
  it("省いた枚（null）は小項目に並べない", () => {
    const body = (b: string) => ({ layout: "content" as const, bullets: [b] });
    const sections = assembleSections([outline("B", ["B1"])], [body("1"), body("2"), body("3"), body("4"), null], 5);
    expect(sections[0].subsections?.map((x) => x.bullets[0])).toEqual(["1", "2", "3", "4"]);
  });

  it("スライドごとの中身を、中項目・小項目の形に戻す。出典はスライドごとには持たない", () => {
    const outlines = [outline("A"), outline("B", ["B1", "B2"])];
    const bodies = [
      { layout: "content" as const, bullets: ["a"] },
      { layout: "two-content" as const, bullets: ["b1"], right: ["r"] },
      { layout: "content" as const, bullets: ["b2"] },
    ];
    expect(assembleSections(outlines, bodies, 1)).toEqual([
      { heading: "A", layout: "content", bullets: ["a"], sources: [] },
      {
        heading: "B",
        bullets: [],
        sources: [],
        subsections: [
          { heading: "B1", layout: "two-content", bullets: ["b1"], right: ["r"], sources: [] },
          { heading: "B2", layout: "content", bullets: ["b2"], sources: [] },
        ],
      },
    ]);
  });
});

describe("normalizeSlide", () => {
  const raw = {
    layout: "content" as const,
    bullets: ["a"],
    right: [] as string[],
    leftLabel: "",
    rightLabel: "",
    caption: "",
    bubbles: [] as string[],
    code: "",
  };
  const limits = { maxBullets: 5, maxCodeBullets: 2, maxCodeLines: 3, maxComboCodeLines: 2 };

  it("「1つのコンテンツ」は見出し行の下に説明行を付けた入れ子にし、行数は上限で切る", () => {
    const out = normalizeSlide(
      { ...raw, bullets: ["A", "B", "C"], details: [["a1", "a2", "a3"], ["b1"], ["c1"]] },
      { ...limits, maxHeadings: 2, maxDetails: 2 },
    );
    expect(out).toEqual({ layout: "content", bullets: ["A", "\ta1", "\ta2", "B", "\tb1"] });
  });

  it("説明行がすべて空なら、今までどおり平らな箇条書きのまま", () => {
    expect(normalizeSlide({ ...raw, bullets: ["a", "b"], details: [[], [""]] }, limits)).toEqual({
      layout: "content",
      bullets: ["a", "b"],
    });
  });

  it("置き方で使う項目だけを残し、前後の空白と空の項目を落とし、上限で切る", () => {
    expect(
      normalizeSlide(
        { ...raw, layout: "comparison", bullets: [" a ", "", "b", "c"], right: ["x"], leftLabel: " A ", rightLabel: "B", caption: "使わない" },
        { ...limits, maxBullets: 2 },
      ),
    ).toEqual({ layout: "comparison", leftLabel: "A", bullets: ["a", "b"], rightLabel: "B", right: ["x"] });
  });

  it("比較の小見出しが無ければ2つのコンテンツ、右の段も無ければ1つのコンテンツにする", () => {
    expect(normalizeSlide({ ...raw, layout: "comparison", right: ["x"] }, limits)).toEqual({
      layout: "two-content",
      bullets: ["a"],
      right: ["x"],
    });
    expect(normalizeSlide({ ...raw, layout: "two-content" }, limits)).toEqual({ layout: "content", bullets: ["a"] });
  });

  it("説明文・吹き出しの文が空なら1つのコンテンツにする。吹き出しは2つまで", () => {
    expect(normalizeSlide({ ...raw, layout: "content-with-caption", caption: " " }, limits)).toEqual({
      layout: "content",
      bullets: ["a"],
    });
    expect(normalizeSlide({ ...raw, layout: "bubbles" }, limits)).toEqual({ layout: "content", bullets: ["a"] });
    expect(normalizeSlide({ ...raw, layout: "bubbles", bubbles: ["1", "2", "3"] }, limits)).toEqual({
      layout: "bubbles",
      bullets: ["a"],
      bubbles: ["1", "2"],
    });
  });
});

describe("normalizeSlide（コード）", () => {
  const raw = {
    layout: "code" as const,
    bullets: ["a", "b", "c"],
    details: [] as string[][],
    right: [] as string[],
    leftLabel: "",
    rightLabel: "",
    caption: "",
    bubbles: [] as string[],
    code: "\n  x = 1\n  y = 2\n",
  };
  const limits = { maxBullets: 5, maxCodeBullets: 2, maxCodeLines: 3, maxComboCodeLines: 2 };

  it("コードは字下げを残して前後の空行を落とし、箇条書きはコード用の上限で切る", () => {
    expect(normalizeSlide(raw, limits)).toEqual({ layout: "code", bullets: ["a", "b"], code: "  x = 1\n  y = 2" });
  });

  it("コードが空なら1つのコンテンツにする", () => {
    expect(normalizeSlide({ ...raw, code: " " }, limits)).toEqual({ layout: "content", bullets: ["a", "b", "c"] });
  });
});

describe("図解の廃止（古い履歴の読み替え）", () => {
  const base = { heading: "h", sources: [] };
  it("図解の置き方の履歴は、図を外して文字だけの置き方に読み替える", () => {
    const sections = parseSections([
      { ...base, layout: "content-code-diagram", bullets: ["a"], code: "x = 1", diagram: "{}" },
      { ...base, layout: "diagram", bullets: ["a"], diagram: "{}" },
      { ...base, layout: "content-diagram", bullets: ["a"], diagram: "{}" },
      { ...base, layout: "diagram-full", bullets: [], diagram: "{}" },
      { ...base, layout: "diagram-full", bullets: ["a"], diagram: "{}", subsections: [{ ...base, layout: "diagram", bullets: [], diagram: "{}" }] },
    ]);
    expect(sections.map((s) => s.layout)).toEqual(["code", "content", "content", "title-only", "content"]);
    expect(sections[4].subsections?.[0].layout).toBe("content");
    expect(sections.every((s) => !("diagram" in s))).toBe(true);
  });
});

describe("attributeSources", () => {
  const topics = [
    { topic: "t1", heading: "仕組み" },
    { topic: "t2", heading: "歴史" },
  ];
  const a = { title: "A", url: "https://a.example" };
  const b = { title: "B", url: "https://b.example" };

  it("出典を引用したブロックが属する番号の区間から、使ったスライドの見出しを付ける", () => {
    const blocks = [
      { text: "【1】仕組みの要点。", cited: [] },
      { text: "仕組みの事実。", cited: [a] },
      { text: "\n【スライド2】歴史の要点。", cited: [b] },
      { text: "歴史の別の事実。", cited: [a] },
    ];
    expect(attributeSources(blocks, topics)).toEqual([
      { ...a, usedIn: ["仕組み", "歴史"] },
      { ...b, usedIn: ["歴史"] },
    ]);
  });

  it("番号の見出しが無い・範囲外のときは usedIn を付けない", () => {
    expect(attributeSources([{ text: "見出しなし", cited: [a] }], topics)).toEqual([a]);
    expect(attributeSources([{ text: "【9】範囲外", cited: [a] }], topics)).toEqual([a]);
  });
});

describe("行末の句点と見出し行の分割", () => {
  it("最後の「。」を外す", () => {
    expect(stripPeriod("値を入れる。")).toBe("値を入れる");
  });
  it("見出し行が4つなら2枚に分ける", () => {
    const body = { layout: "content" as const, bullets: ["a", "\t説明a", "b", "\t説明b", "c", "\t説明c", "d", "\t説明d"] };
    expect(splitNested(body).map((p) => p.bullets)).toEqual([
      ["a", "\t説明a", "b", "\t説明b"],
      ["c", "\t説明c", "d", "\t説明d"],
    ]);
  });
});

describe("見出しの前の名前（テンプレート）", () => {
  it("小項目の各枚に役割と名前が付き、コードの枚は名前なし・補足は AI の名前", () => {
    const b = (n: string) => ({ layout: "content" as const, bullets: [n] });
    const bodies = [b("1"), b("2"), b("3"), b("4"), { ...b("5"), label: "よくある間違い" }];
    const subs = assembleSections([outline("B", ["B1"])], bodies, 5)[0].subsections!;
    expect(subs.map((s) => s.label)).toEqual(["概要説明", undefined, "テストプログラムの解説", "実行結果の解説", "よくある間違い"]);
    expect(subs.map((s) => s.role)).toEqual(["overview", "code", "explain", "result", "supplement"]);
    expect(subs.every((s) => s.heading === "B1")).toBe(true);
  });
});

describe("コードのみの置き方", () => {
  const limits = { maxBullets: 5, maxCodeBullets: 3, maxCodeLines: 10, maxCodeOnlyLines: 20 };
  const raw = (layout: "code" | "code-only") => ({
    layout, bullets: ["説明"], right: [], leftLabel: "", rightLabel: "", caption: "", bubbles: [],
    code: Array.from({ length: 25 }, (_, i) => `x${i} = ${i}`).join("\n"),
  });
  it("コードのみは箇条書きを持たず、20行まで残す", () => {
    const body = normalizeSlide(raw("code-only"), limits);
    expect(body.layout).toBe("code-only");
    expect(body.bullets).toEqual([]);
    expect(body.code!.split("\n")).toHaveLength(20);
  });
  it("ふつうのコードは10行まで", () => {
    expect(normalizeSlide(raw("code"), limits).code!.split("\n")).toHaveLength(10);
  });
});

describe("単語解説", () => {
  const limits = { maxBullets: 5, maxCodeBullets: 3, maxCodeLines: 10, maxHeadings: 4, maxDetails: 3 };
  const base = { layout: "content" as const, bullets: ["要件"], details: [["説明"]], right: [], leftLabel: "", rightLabel: "", caption: "", bubbles: [], code: "" };
  it("短い単語は1行、長い単語は「用語：」の下に2段目で並ぶ", () => {
    const body = normalizeSlide(
      { ...base, glossary: [{ term: "リスト", description: "値を順に並べたもの。", points: [] }, { term: "クラス", description: "", points: ["設計図。", "型の元になる"] }] },
      limits,
    );
    expect(body.bullets).toEqual(["単語解説", "\tリスト：値を順に並べたもの", "\tクラス：", "\t\t設計図", "\t\t型の元になる", "要件", "\t説明"]);
  });
  it("単語解説のまとまりの後ろだけ、1行ぶん多く空ける", () => {
    const lines = ["単語解説", "\tA：a", "要件", "\t説明"];
    expect(paragraphGap(lines, 1)).toBeGreaterThan(paragraphGap(lines, 3));
  });
  it("説明が長い単語は、単語解説だけで1枚になる", () => {
    const body = { layout: "content" as const, bullets: ["単語解説", "\tクラス：", "\t\t設計図", "要件", "\t説明"] };
    expect(splitNested(body).map((p) => p.bullets)).toEqual([["単語解説", "\tクラス：", "\t\t設計図"], ["要件", "\t説明"]]);
  });
});

describe("補足は1枚にまとめる", () => {
  it("見出し行が4つあっても、補足の枚は分けずに最初の2つだけ残す", () => {
    const four = { layout: "content" as const, bullets: ["a", "\t1", "b", "\t2", "c", "\t3", "d", "\t4"], label: "よくある間違い" };
    const none = { layout: "content" as const, bullets: ["x"] };
    const subs = assembleSections([outline("B", ["B1"])], [none, none, none, none, four], 5)[0].subsections!;
    const supplements = subs.filter((s) => s.role === "supplement");
    expect(supplements).toHaveLength(1);
    expect(supplements[0].bullets).toEqual(["a", "\t1", "b", "\t2"]);
    expect(supplements[0].label).toBe("よくある間違い");
  });
});
