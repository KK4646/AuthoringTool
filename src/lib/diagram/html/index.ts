import type { DiagramSpec } from "../spec";
import type { RenderResult } from "../render";
import { renderSpec } from "../render";
import type { DiagramAlign } from "../scene";
import { renderFitting } from "./common";
import { buildSteps } from "./steps";

// ブラウザ専用の入口。HTML + CSS で組める種類は、ブラウザの実際の文字組みで描く。
// 収まらなかったり、まだ HTML 版が無い種類は、決まった計算で描く SVG 版（render.ts）に任せる

const BUILDERS: Partial<Record<DiagramSpec["type"], (spec: never, f: number, W: number, H: number) => string>> = {
  steps: buildSteps as (spec: never, f: number, W: number, H: number) => string,
};

export function renderAuto(spec: DiagramSpec, W: number, H: number, align: DiagramAlign = "center"): RenderResult {
  const build = BUILDERS[spec.type];
  if (build && typeof document !== "undefined") {
    const html = renderFitting(W, H, (f) => build(spec as never, f, W, H));
    if (html) return { ok: true, svg: html.svg, fontSize: html.fontSize };
  }
  return renderSpec(spec, W, H, align);
}
