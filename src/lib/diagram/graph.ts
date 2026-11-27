import { Graph, layout } from "@dagrejs/dagre";
import { ACCENT, ARROW, BORDERS, INK, LINE_HEIGHT, PALE, PASTELS, fitScale, type Prim, type Scene } from "./scene";
import { backPath, elbowPath } from "./orth";
import { maxLineWidth, wrapText } from "./text";
import type { DiagramSpec } from "./spec";

// 箱と矢印の図（流れ図・相関図・マインドマップ）。位置は dagre が計算し、箱の大きさは文字から決める

// outline は背景を塗らず枠線だけで囲む、square は角を立てる（HTML 版で使う。SVG 版は使わない）
export type GNode = { id: string; label: string; shape: "box" | "round" | "diamond"; fill: string; stroke: string; big?: boolean; outline?: boolean; square?: boolean };
export type GEdge = { from: string; to: string; label?: string; color?: string };

type Placed = { node: GNode; lines: string[]; x: number; y: number; w: number; h: number };

// 菱形に文字を収めるため、箱より大きく取る（内側の四角が菱形に収まる倍率）
const DIAMOND = 1.7;

function sizeNode(node: GNode, f: number, maxTextW: number): { lines: string[]; w: number; h: number } | null {
  const size = node.big ? f * 1.15 : f;
  const lines = wrapText(node.label, node.shape === "diamond" ? maxTextW * 0.8 : maxTextW, size, node.shape === "diamond" ? 3 : 4);
  if (!lines) return null;
  const padX = size * 0.9;
  const padY = size * 0.6;
  let w = maxLineWidth(lines, size) + padX * 2;
  let h = lines.length * size * LINE_HEIGHT + padY * 2;
  if (node.shape === "diamond") {
    w *= DIAMOND;
    h *= DIAMOND;
  }
  if (node.shape === "round") w = Math.max(w, h * 1.4);
  return { lines, w, h };
}

// 菱形の縁まで、点 p から中心 c に向かって進めた点（dagre は外接する四角で止めるため、菱形では隙間ができる）
export function clipDiamond(p: { x: number; y: number }, c: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  const a = Math.abs(p.x - c.x) / (c.w / 2);
  const b = Math.abs(p.y - c.y) / (c.h / 2);
  const d = a + b;
  if (d <= 1) return p;
  const t = 1 - 1 / d;
  return { x: p.x + (c.x - p.x) * t, y: p.y + (c.y - p.y) * t };
}

export function edgePath(points: { x: number; y: number }[], sharp = false): string {
  if (points.length < 2) return "";
  // 流れ図は角を丸めず、折れ線にする（HTML 版と同じ見た目）
  if (sharp) return `M${points[0].x},${points[0].y} ${points.slice(1).map((p) => `L${p.x},${p.y}`).join(" ")}`;
  const [first, ...rest] = points;
  if (rest.length === 1) return `M${first.x},${first.y} L${rest[0].x},${rest[0].y}`;
  // 折れ点の角を丸める：各折れ点の手前で止めて、折れ点を制御点にする曲線でつなぐ
  let d = `M${first.x},${first.y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    const mid1 = { x: (prev.x + cur.x) / 2, y: (prev.y + cur.y) / 2 };
    const mid2 = { x: (cur.x + next.x) / 2, y: (cur.y + next.y) / 2 };
    d += ` L${i === 1 ? prev.x : mid1.x},${i === 1 ? prev.y : mid1.y} L${mid1.x},${mid1.y} Q${cur.x},${cur.y} ${mid2.x},${mid2.y}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last.x},${last.y}`;
}

function layoutOnce(
  nodes: GNode[],
  edges: GEdge[],
  f: number,
  W: number,
  rankdir: "TB" | "LR",
  arrows: boolean,
  widen = 1,
): Scene | null {
  // 1つの箱の文字の幅。上下に流れる図は枠の半分まで、左右に流れる図は段が増えるので狭めに取る
  const maxTextW = Math.max(f * 5, (rankdir === "TB" ? Math.min(W * 0.5, f * 14) : Math.min(W * 0.3, f * 11)) * widen);
  const g = new Graph({ multigraph: false });
  g.setGraph({ rankdir, nodesep: f * 1.2, ranksep: f * 1.7, edgesep: f * 0.6, marginx: f * 0.8, marginy: f * 0.8, acyclicer: "greedy" });
  g.setDefaultEdgeLabel(() => ({}));
  const sized = new Map<string, { lines: string[]; w: number; h: number }>();
  for (const n of nodes) {
    const s = sizeNode(n, f, maxTextW);
    if (!s) return null;
    sized.set(n.id, s);
    g.setNode(n.id, { width: s.w, height: s.h });
  }
  const labelSize = new Map<string, { lines: string[]; w: number; h: number }>();
  for (const e of edges) {
    const key = `${e.from}\0${e.to}`;
    if (e.label) {
      const ls = f * 0.85;
      const lines = wrapText(e.label, maxTextW, ls, 2);
      if (!lines) return null;
      const size = { lines, w: maxLineWidth(lines, ls) + ls * 0.8, h: lines.length * ls * LINE_HEIGHT + ls * 0.4 };
      labelSize.set(key, size);
      g.setEdge(e.from, e.to, { width: size.w, height: size.h, labelpos: "c" });
    } else {
      g.setEdge(e.from, e.to, {});
    }
  }
  // ラベルを線のそばに置くので、ラベルの分だけ段の間をあける（上下に流れる図はラベルの高さ、左右は幅の2倍）
  if (labelSize.size > 0) {
    const lwMax = Math.max(...[...labelSize.values()].map((l) => l.w));
    const lhMax = Math.max(...[...labelSize.values()].map((l) => l.h));
    g.setGraph({ ...g.graph(), ranksep: f * 1.7 + (rankdir === "TB" ? lhMax + 12 : lwMax * 2 + 24) });
  }
  layout(g);

  const placed = new Map<string, Placed>();
  for (const n of nodes) {
    const p = g.node(n.id);
    const s = sized.get(n.id)!;
    placed.set(n.id, { node: n, lines: s.lines, x: p.x, y: p.y, w: s.w, h: s.h });
  }

  const prims: Prim[] = [];
  const blocks: Scene["blocks"] = [];
  // 矢印を先に描き、箱で端を隠す
  const labelPrims: Prim[] = [];
  for (const e of edges) {
    const pe = g.edge(e.from, e.to);
    if (!pe?.points?.length) continue;
    const pts = pe.points.map((p: { x: number; y: number }) => ({ x: p.x, y: p.y }));
    const a = placed.get(e.from)!;
    const b = placed.get(e.to)!;
    if (a.node.shape === "diamond") pts[0] = clipDiamond(pts[0], a);
    if (b.node.shape === "diamond") pts[pts.length - 1] = clipDiamond(pts[pts.length - 1], b);
    // 流れ図（arrows）は直角に折れる線、マインドマップは曲線
    const dir = rankdir;
    const forward = dir === "TB" ? b.y > a.y + 1 : b.x > a.x + 1;
    const bound = Math.max(...[...placed.values()].map((q) => (dir === "TB" ? q.x + q.w / 2 : q.y + q.h / 2)));
    const lw0 = labelSize.get(`${e.from}\0${e.to}`)?.w ?? 0;
    // 戻る線は、ラベルが他の箱にかからないよう、全部の箱から（ラベルの半分の幅 + 余白）離す
    const lh0 = labelSize.get(`${e.from}\0${e.to}`)?.h ?? 0;
    const orth = arrows ? (forward ? elbowPath(a, b, dir, lw0, lh0) : backPath(a, b, dir, f * 0.9, bound, lw0, lh0, [...placed.values()], (g.graph().ranksep ?? f * 1.7) / 2)) : null;
    prims.push({ k: "path", d: orth ? orth.d : edgePath(pts), stroke: e.color ?? ARROW, sw: arrows ? 3.5 : 4.5, arrow: arrows });
    const ls = labelSize.get(`${e.from}\0${e.to}`);
    if (ls && pe.x !== undefined) {
      const lx = orth ? orth.label.x : pe.x;
      const ly = orth ? orth.label.y : pe.y;
      labelPrims.push({ k: "text", x: lx, y: ly, lines: ls.lines, size: f * 0.85, weight: 700, fill: PALE, anchor: "middle" });
      blocks.push({ x: lx - ls.w / 2, y: ly - ls.h / 2, w: ls.w, h: ls.h });
    }
  }
  for (const p of placed.values()) {
    const { node, x, y, w, h, lines } = p;
    const stroke = node.stroke;
    if (node.shape === "diamond") {
      prims.push({ k: "polygon", points: [[x, y - h / 2], [x + w / 2, y], [x, y + h / 2], [x - w / 2, y]], fill: node.fill, stroke, sw: 3, shadow: true });
    } else {
      prims.push({ k: "rect", x: x - w / 2, y: y - h / 2, w, h, rx: node.shape === "round" ? h / 2 : 12, fill: node.fill, stroke, sw: 3, shadow: true });
    }
    prims.push({ k: "text", x, y, lines, size: node.big ? f * 1.15 : f, weight: 700, fill: INK, anchor: "middle" });
    blocks.push({ x: x - w / 2, y: y - h / 2, w, h });
  }
  prims.push(...labelPrims);

  const { width, height } = g.graph();
  // 戻る矢印は図の外側（上下に流れる図は右、左右に流れる図は下）を回るので、その分を足す
  const hasBack =
    arrows &&
    edges.some((e) => {
      const a = placed.get(e.from)!;
      const b = placed.get(e.to)!;
      return !(rankdir === "TB" ? b.y > a.y + 1 : b.x > a.x + 1);
    });
  // 戻る矢印の線とラベル（中心が線の上）が収まる幅
  const backW = Math.max(
    f * 0.9,
    ...edges.map((e) => (labelSize.get(`${e.from}\0${e.to}`)?.w ?? 0) + f * 0.8),
  );
  const extra = hasBack ? (rankdir === "TB" ? backW + f * 1.2 : f * 3) : 0;
  return { w: (width ?? 0) + (rankdir === "TB" ? extra : 0), h: (height ?? 0) + (rankdir === "LR" ? extra : 0), prims, blocks };
}

// 上下と左右の両方で配置し、枠に大きく収まる方を使う（図の枠は縦長にも横長にもなるため）
export function layoutGraph(nodes: GNode[], edges: GEdge[], f: number, W: number, H: number, prefer: "TB" | "LR", arrows = true): Scene | null {
  // 文字の折り返し幅も2通り試す（広いほど折り返しが減るが、全体は横に伸びて縮む）
  const tries = (["TB", "LR"] as const).flatMap((dir) =>
    [1, 1.5].flatMap((widen) => {
      const s = layoutOnce(nodes, edges, f, W, dir, arrows, widen);
      return s ? [{ dir, scene: s, scale: fitScale(s, W, H) }] : [];
    }),
  );
  if (tries.length === 0) return null;
  // 向きの目安（prefer）は、ほぼ同じ大きさのときだけ優先する
  tries.sort((a, b) => b.scale * (b.dir === prefer ? 1.08 : 1) - a.scale * (a.dir === prefer ? 1.08 : 1));
  return tries[0].scene;
}

// 仕様から、箱と矢印の一覧にする（SVG 版・HTML 版で共通）
export type GraphInput = { nodes: GNode[]; edges: GEdge[]; prefer: "TB" | "LR"; arrows: boolean };

export function flowToGraph(spec: Extract<DiagramSpec, { type: "flow" }>): GraphInput {
  const nodes: GNode[] = spec.nodes.map((n, i) => ({
    id: n.id,
    label: n.label,
    shape: n.shape,
    // 判断（ひし形）は橙、始まりと終わり（round）は緑と紫、ふつうの箱は青
    fill: n.shape === "diamond" ? ACCENT.fill : n.shape === "round" ? PASTELS[i === 0 ? 1 : 3] : PASTELS[0],
    stroke: n.shape === "diamond" ? ACCENT.border : n.shape === "round" ? BORDERS[i === 0 ? 1 : 3] : BORDERS[0],
    // ふつうの箱は角を立てた塗り、始まりと終わり（round）は丸みのある塗り（箱と同じ大きさ・同じ作り）、判断（ひし形）は塗り
    square: n.shape === "box",
  }));
  return { nodes, edges: spec.edges, prefer: spec.direction === "LR" ? "LR" : "TB", arrows: true };
}

export function mindmapToGraph(spec: Extract<DiagramSpec, { type: "mindmap" }>): GraphInput {
  const nodes: GNode[] = [{ id: "root", label: spec.root, shape: "round", fill: "#FFFFFF", stroke: BORDERS[0], big: true }];
  const edges: GEdge[] = [];
  spec.branches.forEach((b, i) => {
    const c = (i + 1) % PASTELS.length;
    nodes.push({ id: `b${i}`, label: b.label, shape: "round", fill: PASTELS[c], stroke: BORDERS[c] });
    edges.push({ from: "root", to: `b${i}`, color: BORDERS[c] });
    b.children.forEach((label, j) => {
      nodes.push({ id: `b${i}c${j}`, label, shape: "box", fill: PASTELS[c], stroke: BORDERS[c], outline: true, square: true });
      edges.push({ from: `b${i}`, to: `b${i}c${j}`, color: BORDERS[c] });
    });
  });
  // 木の形は、左から右に広げるほうが枠を使いやすい
  return { nodes, edges, prefer: "LR", arrows: false };
}

export function layoutFlow(spec: Extract<DiagramSpec, { type: "flow" }>, f: number, W: number, H: number): Scene | null {
  const g = flowToGraph(spec);
  return layoutGraph(g.nodes, g.edges, f, W, H, g.prefer, g.arrows);
}

export function layoutMindmap(spec: Extract<DiagramSpec, { type: "mindmap" }>, f: number, W: number, H: number): Scene | null {
  const g = mindmapToGraph(spec);
  return layoutGraph(g.nodes, g.edges, f, W, H, g.prefer, g.arrows);
}
