import { ARROW, BORDERS, INK, PALE, SLIDE_BG, esc, frame, type Built } from "./common";
import { elbowPath } from "./graph";
import { flowToGraph } from "../graph";
import type { DiagramSpec } from "../spec";

type Flow = Extract<DiagramSpec, { type: "flow" }>;

// 担当・分類ごとの帯（スイムレーン）の流れ図。帯は上から下へ並べ、時間は左から右へ進む。
// 段（左右の位置）は、矢印の順番（いちばん長い道のり）から決め、帯の中の高さは帯ごとに決める。
// 進む矢印は直角に折れる線、戻る矢印は帯の下を回り込む線にする

// 戻る矢印の判定と、段（0 始まり）の割り当て。深さ優先で戻る辺を見つけ、それ以外の辺だけで最長経路の段を決める
export function assignRanks(ids: string[], edges: { from: string; to: string }[]): { rank: Map<string, number>; back: Set<number> } {
  const out = new Map<string, number[]>(ids.map((id) => [id, []]));
  edges.forEach((e, i) => out.get(e.from)!.push(i));
  const state = new Map<string, 0 | 1 | 2>();
  const back = new Set<number>();
  const order: string[] = [];
  const visit = (id: string) => {
    state.set(id, 1);
    for (const i of out.get(id)!) {
      const to = edges[i].to;
      if (state.get(to) === 1) back.add(i);
      else if (!state.get(to)) visit(to);
    }
    state.set(id, 2);
    order.push(id);
  };
  // 矢印の入らないノード（始まり）から順に調べる
  const hasIn = new Set(edges.map((e) => e.to));
  for (const id of ids.filter((x) => !hasIn.has(x)).concat(ids)) if (!state.get(id)) visit(id);
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const id of [...order].reverse()) {
    for (const i of out.get(id)!) if (!back.has(i)) rank.set(edges[i].to, Math.max(rank.get(edges[i].to)!, rank.get(id)! + 1));
  }
  return { rank, back };
}

export function buildSwimlane(spec: Flow, f: number, W: number, H: number): Built {
  const g = flowToGraph(spec);
  const lanes = spec.lanes!;
  const laneIndex = new Map(lanes.map((l, i) => [l.id, i]));
  const { rank, back } = assignRanks(spec.nodes.map((n) => n.id), spec.edges);
  const nodeHtml = (id: string) => {
    const n = g.nodes.find((x) => x.id === id)!;
    const size = f;
    const diamond = n.shape === "diamond";
    const pad = diamond ? `${size * 1.0}px ${size * 2.0}px` : `${size * 0.6}px ${size * 0.9}px`;
    const radius = n.shape === "round" ? "999px" : n.square ? "4px" : "12px";
    const bg = diamond
      ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;overflow:visible"><polygon points="50,2 98,50 50,98 2,50" fill="${n.fill}" stroke="${n.stroke}" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`
      : "";
    const box = diamond
      ? ""
      : n.outline
        ? `background:${SLIDE_BG};border:3px solid ${n.stroke};border-radius:${radius};`
        : `background:${n.fill};border:3px solid ${n.stroke};border-radius:${radius};`;
    return (
      `<div data-node="${esc(id)}" data-group="${n.shape}" style="position:absolute;left:0;top:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:max-content;max-width:${f * 9}px;min-width:min-content;overflow-wrap:normal;padding:${pad};${box}">` +
      bg +
      `<div data-text style="position:relative;font-weight:700;font-size:${size}px;line-height:1.3;color:${n.outline ? PALE : INK};text-align:center">${esc(n.label)}</div></div>`
    );
  };
  const html = frame(
    W,
    H,
    `<div data-stage style="position:absolute;left:0;top:0;transform-origin:0 0">` +
      lanes.map((_, i) => `<div data-lane="${i}" style="position:absolute;left:0;top:0;background:${i % 2 === 0 ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.1)"};border-radius:6px"></div>`).join("") +
      lanes
        .map(
          (l, i) =>
            `<div data-head="${i}" style="position:absolute;left:0;top:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:${BORDERS[i % BORDERS.length]};border-radius:6px 0 0 6px;padding:0 ${f * 0.6}px"><div data-text style="font-weight:700;font-size:${f * 0.95}px;line-height:1.3;color:${INK};white-space:nowrap">${esc(l.label)}</div></div>`,
        )
        .join("") +
      `<svg data-edges style="position:absolute;left:0;top:0;overflow:visible"><defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${ARROW}"/></marker></defs></svg>` +
      spec.nodes.map((n) => nodeHtml(n.id)).join("") +
      spec.edges
        .map((e, i) =>
          e.label
            ? `<div data-text data-elabel="${i}" style="position:absolute;left:0;top:0;width:max-content;max-width:${f * 8}px;background:${SLIDE_BG};border-radius:6px;padding:${f * 0.05}px ${f * 0.35}px;font-weight:700;font-size:${f * 0.82}px;line-height:1.3;color:${PALE};text-align:center">${esc(e.label)}</div>`
            : "",
        )
        .join("") +
      `</div>`,
  );

  const adjust = (root: HTMLElement): number | false => {
    const stage = root.querySelector<HTMLElement>("[data-stage]");
    const svg = root.querySelector<SVGSVGElement>("[data-edges]");
    if (!stage || !svg) return false;
    const els = new Map([...root.querySelectorAll<HTMLElement>("[data-node]")].map((el) => [el.dataset.node!, el]));
    const labelEls = new Map([...root.querySelectorAll<HTMLElement>("[data-elabel]")].map((el) => [Number(el.dataset.elabel), el]));
    // 同じ役割の箱は、いちばん大きい箱にそろえる
    for (const el of els.values()) {
      el.style.width = "max-content";
      el.style.height = "";
    }
    const groupMax = new Map<string, { w: number; h: number }>();
    for (const el of els.values()) {
      const k = el.dataset.group!;
      const cur = groupMax.get(k) ?? { w: 0, h: 0 };
      groupMax.set(k, { w: Math.max(cur.w, el.offsetWidth), h: Math.max(cur.h, el.offsetHeight) });
    }
    const size = new Map<string, { w: number; h: number }>();
    for (const [id, el] of els) size.set(id, groupMax.get(el.dataset.group!)!);

    const gapAlong = f * 2.4; // 段と段の間（矢印とラベルの場所）
    const gapCross = f * 0.9; // 同じ帯の中で並ぶ箱の間
    const headers = [...root.querySelectorAll<HTMLElement>("[data-head]")];
    const headerTextW = Math.max(...headers.map((h) => (h.firstElementChild as HTMLElement).offsetWidth));
    const headerTextH = Math.max(...headers.map((h) => (h.firstElementChild as HTMLElement).offsetHeight));

    // 帯 × 段 ごとに、順に並べる
    const cells = new Map<string, string[]>();
    for (const n of spec.nodes) {
      const key = `${laneIndex.get(n.lane!)}:${rank.get(n.id)}`;
      cells.set(key, [...(cells.get(key) ?? []), n.id]);
    }
    const maxRank = Math.max(...rank.values());
    const ranksArr = [...Array(maxRank + 1).keys()];
    const crossMax = Math.max(...[...size.values()].map((s) => s.h));
    const crossMaxTB = Math.max(...[...size.values()].map((s) => s.w));

    // lr = true: 帯を上から下に並べ、時間は左から右へ。lr = false: 帯を左から右に並べ、時間は上から下へ
    const plan = (lr: boolean) => {
      const along = (id: string) => (lr ? size.get(id)!.w : size.get(id)!.h);
      const slotSize = lr ? crossMax : crossMaxTB;
      const rankSpan = ranksArr.map((r) => Math.max(...spec.nodes.filter((n) => rank.get(n.id) === r).map((n) => along(n.id))) + gapAlong);
      const laneSlots = lanes.map((_, li) => Math.max(1, ...ranksArr.map((r) => (cells.get(`${li}:${r}`) ?? []).length)));
      const laneThick = laneSlots.map((k) => k * (slotSize + gapCross) + gapCross);
      const headerAlong = lr ? headerTextW + f * 1.2 : headerTextH + f * 0.9;
      const laneStart: number[] = [];
      laneThick.reduce((c, t, i) => ((laneStart[i] = c), c + t), 0);
      const crossTotal = laneThick.reduce((a, b) => a + b, 0);
      const rankStart: number[] = [];
      rankSpan.reduce((c, t, i) => ((rankStart[i] = c), c + t), headerAlong);
      const alongTotal = headerAlong + rankSpan.reduce((a, b) => a + b, 0);
      const totalW = lr ? alongTotal : crossTotal;
      const totalH = lr ? crossTotal : alongTotal;
      return {
        lr,
        totalW,
        totalH,
        scale: Math.min(W / totalW, H / totalH, 1.25),
        apply: () => {
          const pos = new Map<string, { x: number; y: number; w: number; h: number }>();
          for (const [key, ids] of cells) {
            const [li, r] = key.split(":").map(Number);
            ids.forEach((id, k) => {
              const s = size.get(id)!;
              const a = rankStart[r] + (rankSpan[r] - gapAlong) / 2 + gapAlong / 2;
              const c = laneStart[li] + laneThick[li] / 2 + (k - (ids.length - 1) / 2) * (slotSize + gapCross);
              pos.set(id, { x: lr ? a : c, y: lr ? c : a, w: s.w, h: s.h });
            });
          }
          root.querySelectorAll<HTMLElement>("[data-lane]").forEach((el) => {
            const i = Number(el.dataset.lane);
            Object.assign(el.style, lr
              ? { left: "0px", top: `${laneStart[i]}px`, width: `${totalW}px`, height: `${laneThick[i] - 4}px` }
              : { left: `${laneStart[i]}px`, top: "0px", width: `${laneThick[i] - 4}px`, height: `${totalH}px` });
          });
          headers.forEach((el) => {
            const i = Number(el.dataset.head);
            Object.assign(el.style, lr
              ? { left: "0px", top: `${laneStart[i]}px`, width: `${headerAlong}px`, height: `${laneThick[i] - 4}px`, borderRadius: "6px 0 0 6px" }
              : { left: `${laneStart[i]}px`, top: "0px", width: `${laneThick[i] - 4}px`, height: `${headerAlong}px`, borderRadius: "6px 6px 0 0" });
          });
          for (const [id, el] of els) {
            const p = pos.get(id)!;
            el.style.width = `${p.w}px`;
            el.style.height = `${p.h}px`;
            el.style.left = `${p.x - p.w / 2}px`;
            el.style.top = `${p.y - p.h / 2}px`;
          }
          let paths = "";
          spec.edges.forEach((e, i) => {
            const a = pos.get(e.from)!;
            const b = pos.get(e.to)!;
            const le = labelEls.get(i);
            const lh = le ? le.offsetHeight : 0;
            const lw = le ? le.offsetWidth : 0;
            let d: string;
            let label: { x: number; y: number };
            if (back.has(i) || rank.get(e.to)! <= rank.get(e.from)!) {
              // 戻る矢印: 帯の端（横長は下、縦長は右）を回って戻る
              const laneOfA = laneIndex.get(spec.nodes.find((n) => n.id === e.from)!.lane!)!;
              const r = 14;
              if (lr) {
                const yb = laneStart[laneOfA] + laneThick[laneOfA] - 8;
                const left = b.x < a.x;
                d = `M${a.x},${a.y + a.h / 2} V${yb - r} Q${a.x},${yb} ${a.x + (left ? -r : r)},${yb} H${b.x + (left ? r : -r)} Q${b.x},${yb} ${b.x},${yb - r} V${b.y + b.h / 2}`;
                label = { x: b.x, y: (yb + b.y + b.h / 2) / 2 };
              } else {
                const xb = laneStart[laneOfA] + laneThick[laneOfA] - 8;
                const up = b.y < a.y;
                d = `M${a.x + a.w / 2},${a.y} H${xb - r} Q${xb},${a.y} ${xb},${a.y + (up ? -r : r)} V${b.y + (up ? r : -r)} Q${xb},${b.y} ${xb - r},${b.y} H${b.x + b.w / 2}`;
                label = { x: (xb + b.x + b.w / 2) / 2, y: b.y };
              }
            } else if (lr) {
              const x1 = a.x + a.w / 2;
              const x2 = b.x - b.w / 2;
              if (Math.abs(a.y - b.y) < 2) {
                d = `M${x1},${a.y} L${x2},${b.y}`;
                label = { x: (x1 + x2) / 2, y: a.y - lh / 2 - 6 };
              } else {
                const e1 = elbowPath(a, b, "LR");
                d = e1.d;
                label = e1.label;
              }
            } else {
              const y1 = a.y + a.h / 2;
              const y2 = b.y - b.h / 2;
              if (Math.abs(a.x - b.x) < 2) {
                d = `M${a.x},${y1} L${b.x},${y2}`;
                label = { x: a.x + lw / 2 + 6, y: (y1 + y2) / 2 };
              } else {
                const e1 = elbowPath(a, b, "TB");
                d = e1.d;
                label = e1.label;
              }
            }
            paths += `<path d="${d}" fill="none" stroke="${ARROW}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)"/>`;
            if (le) {
              le.style.left = `${label.x - lw / 2}px`;
              le.style.top = `${label.y - lh / 2}px`;
            }
          });
          svg.setAttribute("width", String(totalW));
          svg.setAttribute("height", String(totalH));
          svg.querySelectorAll("path:not(defs path)").forEach((p) => p.remove());
          svg.insertAdjacentHTML("beforeend", paths);
        },
      };
    };
    // 帯を横に並べるか縦に並べるかを両方試し、枠に大きく収まるほうを使う
    const best = [plan(true), plan(false)].sort((a, b) => b.scale - a.scale)[0];
    best.apply();
    stage.style.transform = `translate(${(W - best.totalW * best.scale) / 2}px, ${(H - best.totalH * best.scale) / 2}px) scale(${best.scale})`;
    return f * best.scale;
  };
  return { html, adjust };
}
