import { describe, expect, it } from "vitest";
import { assembleSections, attributeSources, listSlideTopics, normalizeSlide } from "./research";

const outline = (heading: string, subheadings: string[] = []) => ({ heading, subheadings });

describe("listSlideTopics", () => {
  it("小項目が無い中項目は1枚、小項目があれば小項目ごとに1枚、の並びにする", () => {
    expect(listSlideTopics([outline("A"), outline("B", ["B1", "B2"]), outline("C")])).toEqual([
      { topic: "中項目「A」", heading: "A" },
      { topic: "中項目「B」の小項目「B1」", heading: "B1" },
      { topic: "中項目「B」の小項目「B2」", heading: "B2" },
      { topic: "中項目「C」", heading: "C" },
    ]);
  });
});

describe("assembleSections", () => {
  it("スライドごとの中身を、中項目・小項目の形に戻す。出典はスライドごとには持たない", () => {
    const outlines = [outline("A"), outline("B", ["B1", "B2"])];
    const bodies = [
      { layout: "content" as const, bullets: ["a"] },
      { layout: "two-content" as const, bullets: ["b1"], right: ["r"] },
      { layout: "content" as const, bullets: ["b2"] },
    ];
    expect(assembleSections(outlines, bodies)).toEqual([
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
    diagram: "",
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

  it("図のデータは、描けるものだけ字下げして残し、描けなければ図なしの置き方に戻す", () => {
    const pie = JSON.stringify({ type: "mindmap", root: "r", branches: [{ label: "a" }, { label: "b" }] });
    const ok = normalizeSlide({ ...raw, layout: "diagram", diagram: pie }, limits, () => true);
    expect(ok).toMatchObject({ layout: "diagram" });
    expect((ok as { diagram: string }).diagram).toContain('\n  "type": "mindmap"');
    expect(normalizeSlide({ ...raw, layout: "diagram", bullets: ["a"], diagram: pie }, limits, () => false)).toEqual({
      layout: "content",
      bullets: ["a"],
    });
  });

  it("グラフ・4象限の図は、右に置く置き方でも画面全体の置き方に切り替え、箇条書きは持たない", () => {
    const quadrant = JSON.stringify({
      type: "quadrant",
      xAxis: ["a", "b"],
      yAxis: ["c", "d"],
      points: [{ label: "p", x: 0.1, y: 0.2 }, { label: "q", x: 0.8, y: 0.9 }],
    });
    const flow = JSON.stringify({ type: "flow", nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }], edges: [{ from: "a", to: "b" }] });
    for (const layout of ["diagram", "content-diagram"] as const) {
      expect(normalizeSlide({ ...raw, layout, bullets: ["x"], diagram: quadrant }, limits)).toMatchObject({ layout: "diagram-full", bullets: [] });
      expect(normalizeSlide({ ...raw, layout, bullets: ["x"], diagram: flow }, limits)).toMatchObject({ layout });
    }
    expect(normalizeSlide({ ...raw, layout: "diagram-full", bullets: ["x"], diagram: flow }, limits)).toMatchObject({ layout: "diagram-full", bullets: [] });
    // 図が無ければ、全画面の置き方は使えない
    expect(normalizeSlide({ ...raw, layout: "diagram-full", bullets: ["x"], diagram: "" }, limits).layout).toBe("content");
  });

  it("段階の図も画面全体の置き方にする", () => {
    const steps = JSON.stringify({ type: "steps", steps: [{ title: "a" }, { title: "b" }] });
    expect(normalizeSlide({ ...raw, layout: "diagram", bullets: ["三つの段階"], diagram: steps }, limits)).toEqual({
      layout: "diagram-full",
      bullets: [],
      diagram: steps,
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
    right: [] as string[],
    leftLabel: "",
    rightLabel: "",
    caption: "",
    bubbles: [] as string[],
    code: "",
    diagram: "",
  };
  const limits = { maxBullets: 5, maxCodeBullets: 2, maxCodeLines: 3, maxComboCodeLines: 2 };

  it("字下げを保ち、前後の空行と行末の空白を落とし、行数と箇条書きを上限で切る", () => {
    const code = "\n\nif (x > 0) {   \n  total += x;\n}\nlog(total);\n\n";
    expect(normalizeSlide({ ...raw, code }, limits)).toEqual({
      layout: "code",
      bullets: ["a", "b"],
      code: "if (x > 0) {\n  total += x;\n}",
    });
  });

  it("コードが空なら1つのコンテンツにする", () => {
    expect(normalizeSlide({ ...raw, code: " \n " }, limits)).toEqual({ layout: "content", bullets: ["a", "b", "c"] });
  });
});

describe("normalizeSlide（図解）", () => {
  const raw = {
    layout: "diagram" as const,
    bullets: ["a", "b", "c"],
    right: [] as string[],
    leftLabel: "",
    rightLabel: "",
    caption: "",
    bubbles: [] as string[],
    code: "",
    diagram: "\n flowchart LR\n  A --> B \n",
  };
  const limits = { maxBullets: 5, maxCodeBullets: 2, maxCodeLines: 3, maxComboCodeLines: 2 };

  it("記法の前後の空白を落とし、箇条書きを上限で切る", () => {
    expect(normalizeSlide(raw, limits)).toEqual({ layout: "diagram", bullets: ["a", "b"], diagram: "flowchart LR\n  A --> B" });
  });

  it("箇条書き＋図解は箇条書きを1段の上限まで残す", () => {
    expect(normalizeSlide({ ...raw, layout: "content-diagram" }, limits)).toEqual({
      layout: "content-diagram",
      bullets: ["a", "b", "c"],
      diagram: "flowchart LR\n  A --> B",
    });
  });

  it("箇条書き＋コード＋図解はコードを短く切り、コードか図が無ければある方の置き方にする", () => {
    const combo = { ...raw, layout: "content-code-diagram" as const, code: "a = 1\nb = 2\nc = 3" };
    expect(normalizeSlide(combo, limits)).toEqual({
      layout: "content-code-diagram",
      bullets: ["a", "b"],
      code: "a = 1\nb = 2",
      diagram: "flowchart LR\n  A --> B",
    });
    expect(normalizeSlide({ ...combo, code: "" }, limits).layout).toBe("content-diagram");
    expect(normalizeSlide({ ...combo, diagram: "" }, limits).layout).toBe("code");
  });

  it("記法が空なら1つのコンテンツにする", () => {
    expect(normalizeSlide({ ...raw, diagram: " " }, limits)).toEqual({ layout: "content", bullets: ["a", "b", "c"] });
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
