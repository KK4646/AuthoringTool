import { z } from "zod";

// 図解の中身を表すデータ。AI は座標を書かず、このデータだけを返す（座標は layout/ が計算する）。
// 上限は図が読める量に収めるためのもの。超えるデータは作り直させる（normalizeSlide で検査する）

const label = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().trim().min(1).max(20);
const num = z.number().finite();

const FlowSpec = z.object({
  type: z.literal("flow"),
  // TD は上から下、LR は左から右。両方試して枠に大きく収まる方を使うので、目安でよい
  direction: z.enum(["TD", "LR"]).default("TD"),
  // 担当・分類ごとの帯（スイムレーン）。2〜4本。使うときは、すべてのノードの lane に帯の id を指定する
  lanes: z.array(z.object({ id, label: label(10) })).min(2).max(4).optional(),
  nodes: z
    .array(z.object({ id, label: label(28), shape: z.enum(["box", "round", "diamond"]).default("box"), lane: id.optional() }))
    .min(2)
    .max(10),
  edges: z.array(z.object({ from: id, to: id, label: label(14).optional() })).min(1).max(16),
});

const MindmapSpec = z.object({
  type: z.literal("mindmap"),
  root: label(20),
  branches: z.array(z.object({ label: label(16), children: z.array(label(18)).max(4).default([]) })).min(2).max(6),
});

const TimelineSpec = z.object({
  type: z.literal("timeline"),
  events: z.array(z.object({ when: label(10), label: label(34), detail: label(44).optional() })).min(2).max(6),
});

const SequenceSpec = z.object({
  type: z.literal("sequence"),
  actors: z.array(label(10)).min(2).max(5),
  messages: z.array(z.object({ from: label(10), to: label(10), label: label(22) })).min(1).max(8),
});

const StepsSpec = z.object({
  type: z.literal("steps"),
  steps: z.array(z.object({ title: label(14), text: label(40).optional() })).min(2).max(5),
});

const PieSpec = z.object({
  type: z.literal("pie"),
  unit: z.string().trim().max(6).default(""),
  items: z.array(z.object({ label: label(16), value: num.positive() })).min(2).max(8),
});

const BarSpec = z.object({
  type: z.literal("bar"),
  unit: z.string().trim().max(6).default(""),
  items: z.array(z.object({ label: label(18), value: num.min(0) })).min(2).max(8),
});

const LineSpec = z.object({
  type: z.literal("line"),
  unit: z.string().trim().max(6).default(""),
  points: z.array(z.object({ label: label(8), value: num })).min(3).max(8),
});

const QuadrantSpec = z.object({
  type: z.literal("quadrant"),
  xAxis: z.tuple([label(10), label(10)]), // [左（小）, 右（大）]
  yAxis: z.tuple([label(10), label(10)]), // [下（小）, 上（大）]
  points: z.array(z.object({ label: label(12), x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).min(2).max(8),
});

export const DiagramSpecSchema = z
  .discriminatedUnion("type", [
    FlowSpec,
    MindmapSpec,
    TimelineSpec,
    SequenceSpec,
    StepsSpec,
    PieSpec,
    BarSpec,
    LineSpec,
    QuadrantSpec,
  ])
  .superRefine((spec, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message });
    if (spec.type === "flow") {
      const ids = spec.nodes.map((n) => n.id);
      if (new Set(ids).size !== ids.length) bad("ノードの id が重なっています");
      for (const e of spec.edges) {
        if (!ids.includes(e.from) || !ids.includes(e.to)) bad(`矢印の先が見つかりません: ${e.from} → ${e.to}`);
        if (e.from === e.to) bad("自分自身への矢印は使えません");
      }
      // どのノードも、どれかの矢印につながっていること（孤立したノードは図が散らばる）
      for (const id of ids) if (!spec.edges.some((e) => e.from === id || e.to === id)) bad(`矢印につながっていないノード: ${id}`);
      if (spec.lanes) {
        const laneIds = spec.lanes.map((l) => l.id);
        if (new Set(laneIds).size !== laneIds.length) bad("帯の id が重なっています");
        for (const n of spec.nodes) if (!n.lane || !laneIds.includes(n.lane)) bad(`ノード ${n.id} の lane が帯にありません`);
        // 同じ帯の同じ段に多く重ねると縦に伸びすぎる
        for (const l of laneIds) if (spec.nodes.filter((n) => n.lane === l).length > 6) bad("1つの帯のノードは6個までです");
      } else if (spec.nodes.some((n) => n.lane)) bad("lane を使うときは lanes も書いてください");
    }
    if (spec.type === "mindmap") {
      // 葉が多いと縦に長く伸びて読めなくなる
      if (spec.branches.reduce((n, b) => n + b.children.length, 0) > 14) bad("葉は全体で14個までです");
    }
    if (spec.type === "sequence") {
      for (const m of spec.messages) {
        if (!spec.actors.includes(m.from) || !spec.actors.includes(m.to)) bad(`登場者が見つかりません: ${m.from} → ${m.to}`);
        if (m.from === m.to) bad("自分自身へのメッセージは使えません");
      }
      if (new Set(spec.actors).size !== spec.actors.length) bad("登場者の名前が重なっています");
    }
  });

export type DiagramSpec = z.infer<typeof DiagramSpecSchema>;

// 図の記法の文字列がデータの形（JSON）か。古い履歴の Mermaid の記法と見分けるために使う
export const isSpecText = (text: string): boolean => text.trimStart().startsWith("{");

// 文字列を読んで検査する。失敗のときは AI や利用者に返せる理由を付ける
export function parseSpec(text: string): { ok: true; spec: DiagramSpec } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "図のデータが JSON の形になっていません" };
  }
  const parsed = DiagramSpecSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `${issue.path.join(".") || "図"}: ${issue.message}` };
  }
  return { ok: true, spec: parsed.data };
}

// 画面全体で見せたほうがよい図の種類（数値や位置づけ、段階が主役の図。図を見れば分かるので、言い直しの箇条書きは付けない）。右に小さく置かず、1スライドを使う
export const FULL_SLIDE_TYPES: DiagramSpec["type"][] = ["quadrant", "pie", "bar", "line", "steps"];

// 図のデータの文字列が、画面全体で見せる種類か（読めないデータは false）
export function isFullSlideType(text: string): boolean {
  const parsed = parseSpec(text);
  return parsed.ok && FULL_SLIDE_TYPES.includes(parsed.spec.type);
}
