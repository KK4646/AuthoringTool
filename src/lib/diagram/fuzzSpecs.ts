import { DiagramSpecSchema, type DiagramSpec } from "./spec";

// 乱数で作る図のデータ（乱数テストとブラウザでの確認に使う）
export function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const WORDS = ["利用者", "サーバー", "データベース", "認証", "request", "とても長い名前のついた処理のまとまり", "A", "支払い", "在庫", "通知"];

export function make(r: () => number): DiagramSpec | null {
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const word = () => pick(WORDS).slice(0, 2 + Math.floor(r() * 14));
  const n = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
  const type = pick(["flow", "mindmap", "timeline", "sequence", "steps", "pie", "bar", "line", "quadrant", "cycle", "matrix", "stats", "funnel", "venn"]);
  let raw: unknown;
  if (type === "flow") {
    const count = n(2, 10);
    const nodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}`, label: word(), shape: pick(["box", "round", "diamond"]) }));
    const edges = Array.from({ length: count - 1 }, (_, i) => ({ from: `n${Math.floor(r() * (i + 1))}`, to: `n${i + 1}`, ...(r() < 0.5 ? { label: word().slice(0, 6) } : {}) }));
    const lanes = r() < 0.4 ? [{ id: "l0", label: "利用者" }, { id: "l1", label: "画面" }, { id: "l2", label: "サーバー" }].slice(0, n(2, 3)) : undefined;
    const laned = lanes ? nodes.map((nd) => ({ ...nd, lane: pick(lanes).id })) : nodes;
    raw = { type, direction: pick(["TD", "LR"]), ...(lanes ? { lanes } : {}), nodes: laned, edges };
  } else if (type === "mindmap") {
    raw = { type, root: word(), branches: Array.from({ length: n(2, 6) }, () => ({ label: word(), children: Array.from({ length: n(0, 4) }, word) })) };
  } else if (type === "timeline") {
    raw = { type, events: Array.from({ length: n(2, 6) }, () => ({ when: `${n(1990, 2030)}年`, label: word() })) };
  } else if (type === "sequence") {
    const actors = ["甲", "乙", "丙", "丁", "戊"].slice(0, n(2, 5));
    raw = { type, actors, messages: Array.from({ length: n(1, 8) }, () => {
      const from = pick(actors);
      return { from, to: pick(actors.filter((a) => a !== from)), label: word() };
    }) };
  } else if (type === "steps") {
    raw = { type, steps: Array.from({ length: n(2, 5) }, () => ({ title: word(), ...(r() < 0.7 ? { text: word() } : {}) })) };
  } else if (type === "pie" || type === "bar") {
    raw = { type, unit: pick(["", "%", "件"]), items: Array.from({ length: n(2, 8) }, () => ({ label: word(), value: n(1, 100000) / pick([1, 10]) })) };
  } else if (type === "line") {
    raw = { type, unit: pick(["", "人"]), points: Array.from({ length: n(3, 8) }, (_, i) => ({ label: `${i + 1}月`, value: n(-50, 300) })) };
  } else if (type === "cycle") {
    raw = { type, ...(r() < 0.5 ? { center: word().slice(0, 8) } : {}), steps: Array.from({ length: n(3, 6) }, () => ({ title: word().slice(0, 10), ...(r() < 0.6 ? { text: word() } : {}) })) };
  } else if (type === "matrix") {
    const cols = n(2, 5);
    raw = { type, columns: Array.from({ length: cols }, () => word().slice(0, 8)), rows: Array.from({ length: n(1, 4) }, () => ({ label: word().slice(0, 6), cells: Array.from({ length: cols }, word) })) };
  } else if (type === "stats") {
    raw = { type, items: Array.from({ length: n(2, 4) }, () => ({ value: `${n(1, 99999)}`.slice(0, 6) + pick(["", "件", "%"]), label: word(), ...(r() < 0.5 ? { note: word() } : {}) })) };
  } else if (type === "funnel") {
    raw = { type, levels: Array.from({ length: n(3, 5) }, () => ({ label: word(), ...(r() < 0.6 ? { value: `${n(1, 9999)}` } : {}) })) };
  } else if (type === "venn") {
    raw = { type, sets: Array.from({ length: n(2, 3) }, () => word().slice(0, 8)), ...(r() < 0.5 ? { overlap: word().slice(0, 6) } : {}) };
  } else {
    raw = { type, xAxis: [word().slice(0, 8), word().slice(0, 8)], yAxis: [word().slice(0, 8), word().slice(0, 8)], points: Array.from({ length: n(2, 8) }, () => ({ label: word().slice(0, 12), x: r(), y: r() })) };
  }
  const parsed = DiagramSpecSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
