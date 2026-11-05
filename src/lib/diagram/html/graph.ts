import { Graph, layout } from "@dagrejs/dagre";
import { clipDiamond, edgePath, flowToGraph, mindmapToGraph, type GEdge, type GNode } from "../graph";
import type { DiagramSpec } from "../spec";
import { buildSwimlane } from "./swimlane";
import { ARROW, INK, PALE, SLIDE_BG, SHADOW, esc, frame, type Built } from "./common";

// 箱と矢印の図（流れ図・相関図・マインドマップ）。箱の大きさはブラウザで実際に測り、位置は dagre で計算する。
// 箱と矢印の文字は HTML、矢印の線と菱形は SVG。全体は枠に収まるよう拡大・縮小する（読める大きさの下限は common.ts の MIN_EFFECTIVE）

const MAX_UP = 1.25;

type Box = { x: number; y: number; w: number; h: number };

// 箱 a の出口から箱 b の入口まで、直角に1回ずつ折れる線（角は丸める）。ラベルは線の真ん中に置く
export function elbowPath(a: Box, b: Box, dir: "TB" | "LR"): { d: string; label: { x: number; y: number } } {
  const tb = dir === "TB";
  const x1 = tb ? a.x : a.x + a.w / 2;
  const y1 = tb ? a.y + a.h / 2 : a.y;
  const x2 = tb ? b.x : b.x - b.w / 2;
  const y2 = tb ? b.y - b.h / 2 : b.y;
  const cross = tb ? x2 - x1 : y2 - y1; // 折れる側のずれ
  if (Math.abs(cross) < 2) return { d: `M${x1},${y1} L${x2},${y2}`, label: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 } };
  const sgn = Math.sign(cross);
  if (tb) {
    const ym = (y1 + y2) / 2;
    const r = Math.min(16, Math.abs(cross) / 2, (y2 - y1) / 4);
    return {
      d: `M${x1},${y1} V${ym - r} Q${x1},${ym} ${x1 + sgn * r},${ym} H${x2 - sgn * r} Q${x2},${ym} ${x2},${ym + r} V${y2}`,
      label: { x: (x1 + x2) / 2, y: ym },
    };
  }
  const xm = (x1 + x2) / 2;
  const r = Math.min(16, Math.abs(cross) / 2, (x2 - x1) / 4);
  return {
    d: `M${x1},${y1} H${xm - r} Q${xm},${y1} ${xm},${y1 + sgn * r} V${y2 - sgn * r} Q${xm},${y2} ${xm + r},${y2} H${x2}`,
    label: { x: xm, y: (y1 + y2) / 2 },
  };
}

function nodeHtml(n: GNode, f: number): string {
  const size = n.big ? f * 1.15 : f;
  const diamond = n.shape === "diamond";
  const pad = diamond ? `${size * 1.1}px ${size * 2.2}px` : `${size * 0.6}px ${size * 0.9}px`;
  const bg = diamond
    ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 4px 6px rgba(11,20,38,.45))"><polygon points="50,2 98,50 50,98 2,50" fill="${n.fill}" stroke="${n.stroke}" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`
    : "";
  const radius = n.shape === "round" ? "999px" : n.square ? "4px" : "12px";
  // 枠線だけの箱は塗らず影も付けない。文字は明るい色にする
  const box = diamond
    ? ""
    : n.outline
      ? `background:transparent;border:3px solid ${n.stroke};border-radius:${radius};`
      : `background:${n.fill};border:3px solid ${n.stroke};border-radius:${radius};${SHADOW}`;
  const color = n.outline ? PALE : INK;
  return (
    `<div data-node="${esc(n.id)}" data-group="${n.shape}${n.big ? "-big" : ""}${n.outline ? "-o" : ""}" data-shape="${n.shape}" style="position:absolute;left:0;top:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:max-content;max-width:var(--maxw);min-width:min-content;overflow-wrap:normal;padding:${pad};${box}">` +
    bg +
    `<div data-text style="position:relative;font-weight:700;font-size:${size}px;line-height:1.3;color:${color};text-align:center">${esc(n.label)}</div></div>`
  );
}

type Measured = { id: string; w: number; h: number; shape: string };

export function buildGraph(g: { nodes: GNode[]; edges: GEdge[]; prefer: "TB" | "LR"; arrows: boolean; elbow?: boolean }, f: number, W: number, H: number): Built {
  const pad = f * 0.6;
  const html = frame(
    W,
    H,
    `<div data-stage style="position:absolute;left:0;top:0;transform-origin:0 0">` +
      `<svg data-edges style="position:absolute;left:0;top:0;overflow:visible"><defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ARROW}"/></marker></defs></svg>` +
      g.nodes.map((n) => nodeHtml(n, f)).join("") +
      g.edges
        .map((e, i) =>
          e.label
            ? `<div data-text data-elabel="${i}" style="position:absolute;left:0;top:0;width:max-content;max-width:${f * 9}px;min-width:min-content;overflow-wrap:normal;background:${SLIDE_BG};border-radius:6px;padding:${f * 0.1}px ${f * 0.4}px;font-weight:700;font-size:${f * 0.85}px;line-height:1.3;color:${PALE};text-align:center">${esc(e.label)}</div>`
            : "",
        )
        .join("") +
      `</div>`,
  );

  const adjust = (root: HTMLElement): number | false => {
    const stage = root.querySelector<HTMLElement>("[data-stage]");
    const svg = root.querySelector<SVGSVGElement>("[data-edges]");
    if (!stage || !svg) return false;
    const nodeEls = [...root.querySelectorAll<HTMLElement>("[data-node]")];
    const labelEls = [...root.querySelectorAll<HTMLElement>("[data-elabel]")];

    type Plan = { dir: "TB" | "LR"; scale: number; lw: number; lh: number; apply: () => void };
    const plans: Plan[] = [];
    for (const dir of ["TB", "LR"] as const) {
      for (const widen of [1, 1.5]) {
        // 箱の文字の折り返し幅（上下に流れる図は広め、左右に流れる図は段が増えるので狭め）
        const maxW = Math.max(f * 5, (dir === "TB" ? Math.min(W * 0.5, f * 14) : Math.min(W * 0.3, f * 11)) * widen);
        root.style.setProperty("--maxw", `${maxW}px`);
        // 同じ役割の箱は、いちばん大きい箱にそろえる（大きさの統一感のため）
        for (const el of nodeEls) {
          el.style.width = "max-content"; // 自然な幅に戻す（空にすると幅が最小まで縮む）
          el.style.height = "";
        }
        const groupMax = new Map<string, { w: number; h: number }>();
        for (const el of nodeEls) {
          const k = el.dataset.group!;
          const cur = groupMax.get(k) ?? { w: 0, h: 0 };
          groupMax.set(k, { w: Math.max(cur.w, el.offsetWidth), h: Math.max(cur.h, el.offsetHeight) });
        }
        const sizes = new Map<string, Measured>();
        for (const el of nodeEls) {
          const m = groupMax.get(el.dataset.group!)!;
          sizes.set(el.dataset.node!, { id: el.dataset.node!, w: m.w, h: m.h, shape: el.dataset.shape! });
        }
        const gr = new Graph({ multigraph: false });
        gr.setGraph({ rankdir: dir, nodesep: f * 1.2, ranksep: f * 1.7, edgesep: f * 0.6, marginx: pad, marginy: pad, acyclicer: "greedy" });
        gr.setDefaultEdgeLabel(() => ({}));
        for (const m of sizes.values()) gr.setNode(m.id, { width: m.w, height: m.h });
        g.edges.forEach((e, i) => {
          const le = labelEls.find((el) => Number(el.dataset.elabel) === i);
          if (le) gr.setEdge(e.from, e.to, { width: le.offsetWidth, height: le.offsetHeight, labelpos: "c" });
          else gr.setEdge(e.from, e.to, {});
        });
        layout(gr);
        const { width, height } = gr.graph();
        const lw = width ?? 0;
        const lh = height ?? 0;
        if (lw <= 0 || lh <= 0) continue;
        const scale = Math.min(W / lw, H / lh, MAX_UP);
        plans.push({
          dir,
          scale,
          lw,
          lh,
          apply: () => {
            // 選んだ案の折り返し幅に戻してから、位置を決める（箱の大きさがその幅で測った値になるように）
            root.style.setProperty("--maxw", `${maxW}px`);
            for (const el of nodeEls) {
              const m = sizes.get(el.dataset.node!)!;
              el.style.width = `${m.w}px`;
              el.style.height = `${m.h}px`;
            }
            const placed = new Map<string, { x: number; y: number; w: number; h: number; shape: string }>();
            for (const el of nodeEls) {
              const p = gr.node(el.dataset.node!);
              const m = sizes.get(el.dataset.node!)!;
              el.style.left = `${p.x - m.w / 2}px`;
              el.style.top = `${p.y - m.h / 2}px`;
              placed.set(m.id, { x: p.x, y: p.y, w: m.w, h: m.h, shape: m.shape });
            }
            let paths = "";
            g.edges.forEach((e, i) => {
              const pe = gr.edge(e.from, e.to);
              if (!pe?.points?.length) return;
              const pts = pe.points.map((q: { x: number; y: number }) => ({ x: q.x, y: q.y }));
              const a = placed.get(e.from)!;
              const b = placed.get(e.to)!;
              // 進む向きの矢印は、直角に折れる線にする（流れ図の見やすさのため）。戻る矢印と木の線は dagre の曲線のまま
              const forward = g.elbow && (dir === "TB" ? b.y > a.y + 1 : b.x > a.x + 1);
              const elbow = forward ? elbowPath(a, b, dir) : null;
              if (a.shape === "diamond") pts[0] = clipDiamond(pts[0], a);
              if (b.shape === "diamond") pts[pts.length - 1] = clipDiamond(pts[pts.length - 1], b);
              paths += `<path d="${elbow ? elbow.d : edgePath(pts)}" fill="none" stroke="${e.color ?? ARROW}" stroke-width="${g.arrows ? 3.5 : 4.5}" stroke-linecap="round" stroke-linejoin="round"${g.arrows ? ' marker-end="url(#arrow)"' : ""}/>`;
              const le = labelEls.find((el) => Number(el.dataset.elabel) === i);
              if (le && pe.x !== undefined) {
                const cx = elbow ? elbow.label.x : pe.x;
                const cy = elbow ? elbow.label.y : pe.y;
                le.style.left = `${cx - le.offsetWidth / 2}px`;
                le.style.top = `${cy - le.offsetHeight / 2}px`;
              }
            });
            svg.setAttribute("width", String(lw));
            svg.setAttribute("height", String(lh));
            svg.querySelectorAll("path:not(defs path)").forEach((p) => p.remove());
            svg.insertAdjacentHTML("beforeend", paths);
          },
        });
      }
    }
    if (plans.length === 0) return false;
    // 大きく収まる向きを選ぶ（向きの目安は、ほぼ同じ大きさのときだけ優先）
    plans.sort((a, b) => b.scale * (b.dir === g.prefer ? 1.08 : 1) - a.scale * (a.dir === g.prefer ? 1.08 : 1));
    const best = plans[0];
    best.apply();
    stage.style.transform = `translate(${(W - best.lw * best.scale) / 2}px, ${(H - best.lh * best.scale) / 2}px) scale(${best.scale})`;
    return f * best.scale;
  };
  return { html, adjust };
}

export const buildFlow = (spec: Extract<DiagramSpec, { type: "flow" }>, f: number, W: number, H: number): Built =>
  spec.lanes ? buildSwimlane(spec, f, W, H) : buildGraph({ ...flowToGraph(spec), elbow: true }, f, W, H);
export const buildMindmap = (spec: Extract<DiagramSpec, { type: "mindmap" }>, f: number, W: number, H: number): Built => buildGraph(mindmapToGraph(spec), f, W, H);

