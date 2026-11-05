import { layoutBar, layoutLine, layoutPie, layoutQuadrant } from "./charts";
import { layoutFlow, layoutMindmap } from "./graph";
import { layoutSequence, layoutSteps, layoutTimeline } from "./lists";
import { fitScale, minFont, toSvg, validate, type DiagramAlign, type Scene } from "./scene";
import { HTML_ONLY_TYPES, parseSpec, type DiagramSpec } from "./spec";

// 図のデータを SVG にする入口。座標は決まった計算だけで作り、崩れがないか調べてから返す。
// 崩れた場合は文字の大きさを変えてやり直し、どれも駄目なら失敗として返す（壊れた図は出さない）

// 基準の文字の大きさ（1インチ = 100 の単位で、22 は約16pt）。大きいほうから試す
const FONT_LADDER = [28, 24, 21, 18, 16];
// 拡大・縮小したあとの一番小さい文字の下限（10pt 相当）。これより小さくなる図は読めないので失敗にする
const MIN_EFFECTIVE_FONT = 14;

function layoutOf(spec: DiagramSpec, f: number, W: number, H: number): Scene | null {
  switch (spec.type) {
    case "flow":
      return layoutFlow(spec, f, W, H);
    case "mindmap":
      return layoutMindmap(spec, f, W, H);
    case "timeline":
      return layoutTimeline(spec, f, W, H);
    case "sequence":
      return layoutSequence(spec, f, W);
    case "steps":
      return layoutSteps(spec, f, W, H);
    case "pie":
      return layoutPie(spec, f, W, H);
    case "bar":
      return layoutBar(spec, f, W, H);
    case "line":
      return layoutLine(spec, f, W, H);
    case "quadrant":
      return layoutQuadrant(spec, f, W, H);
    // HTML 版だけの種類（SVG 版は持たない）
    case "cycle":
    case "matrix":
    case "stats":
    case "funnel":
    case "venn":
      return null;
  }
}

export type RenderResult = { ok: true; svg: string; fontSize: number } | { ok: false; error: string };

// W・H は枠の大きさ（インチ × 100）
export function renderSpec(spec: DiagramSpec, W: number, H: number, align: DiagramAlign = "center"): RenderResult {
  let best: { scene: Scene; effective: number } | null = null;
  let lastProblem = "どの文字の大きさでも収まりませんでした";
  for (const f of FONT_LADDER) {
    let scene: Scene | null;
    try {
      scene = layoutOf(spec, f, W, H);
    } catch (e) {
      lastProblem = e instanceof Error ? e.message : "配置の計算に失敗しました";
      continue;
    }
    if (!scene || scene.w <= 0 || scene.h <= 0) continue;
    const problems = validate(scene);
    if (problems.length > 0) {
      lastProblem = problems[0];
      continue;
    }
    const effective = minFont(scene) * fitScale(scene, W, H);
    if (!best || effective > best.effective) best = { scene, effective };
    // 十分に大きく読めるなら、これ以上は探さない
    if (effective >= 20) break;
  }
  if (!best) return { ok: false, error: lastProblem };
  if (best.effective < MIN_EFFECTIVE_FONT) return { ok: false, error: "文字が小さくなりすぎて読めません" };
  return { ok: true, svg: toSvg(best.scene, W, H, align), fontSize: best.effective };
}

// 文字列（JSON）から SVG を作る
export function renderSpecText(text: string, W: number, H: number, align: DiagramAlign = "center"): RenderResult {
  const parsed = parseSpec(text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return renderSpec(parsed.spec, W, H, align);
}

// 図のデータが読めて、どの枠の大きさ（W・H の組）でも崩れなく描けるか
export function canDrawDiagram(text: string, sizes: number[][]): boolean {
  const parsed = parseSpec(text);
  if (!parsed.ok) return false;
  // HTML 版だけの種類は、サーバーでは描けるかを確かめられない。データの形が正しければ通し、画面で描く
  if (HTML_ONLY_TYPES.includes(parsed.spec.type)) return true;
  // 帯つきの流れ図は、帯を無視した SVG 版では収まりが違う（画面の HTML 版は帯の配置を自分で計算する）ので、データの形だけ確かめる
  if (parsed.spec.type === "flow" && parsed.spec.lanes) return true;
  return sizes.every(([W, H]) => renderSpec(parsed.spec, W, H).ok);
}
