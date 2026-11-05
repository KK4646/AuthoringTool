import type { DiagramSpec } from "../spec";
import type { RenderResult } from "../render";
import { renderSpec } from "../render";
import type { DiagramAlign } from "../scene";
import { renderFitting, type Built } from "./common";
import { buildBar } from "./bar";
import { buildCycle } from "./cycle";
import { buildFunnel } from "./funnel";
import { buildMatrix } from "./matrix";
import { buildStats } from "./stats";
import { buildVenn } from "./venn";
import { buildLine } from "./line";
import { buildFlow, buildMindmap } from "./graph";
import { buildPie } from "./pie";
import { buildQuadrant } from "./quadrant";
import { buildSequence } from "./sequence";
import { buildSteps } from "./steps";
import { buildTimeline } from "./timeline";

// ブラウザ専用の入口。HTML + CSS で組める種類は、ブラウザの実際の文字組みで描く。
// 収まらなかったり、まだ HTML 版が無い種類は、決まった計算で描く SVG 版（render.ts）に任せる

type Builder = (spec: never, f: number, W: number, H: number) => string | Built;
const BUILDERS: Partial<Record<DiagramSpec["type"], Builder>> = {
  steps: buildSteps as Builder,
  timeline: buildTimeline as Builder,
  bar: buildBar as Builder,
  pie: buildPie as Builder,
  line: buildLine as Builder,
  quadrant: buildQuadrant as Builder,
  sequence: buildSequence as Builder,
  flow: buildFlow as Builder,
  mindmap: buildMindmap as Builder,
  cycle: buildCycle as Builder,
  matrix: buildMatrix as Builder,
  stats: buildStats as Builder,
  funnel: buildFunnel as Builder,
  venn: buildVenn as Builder,
};

export function renderAuto(spec: DiagramSpec, W: number, H: number, align: DiagramAlign = "center"): RenderResult {
  const build = BUILDERS[spec.type];
  if (build && typeof document !== "undefined") {
    const html = renderFitting(W, H, (f) => build(spec as never, f, W, H));
    if (html) return { ok: true, svg: html.svg, fontSize: html.fontSize };
  }
  return renderSpec(spec, W, H, align);
}
