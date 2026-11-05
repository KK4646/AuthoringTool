import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { renderSpec } from "./render";
import { DiagramSpecSchema, type DiagramSpec } from "./spec";

// 乱数で作った大量のデータを流し、「例外で落ちない・NaN の座標が出ない・失敗は失敗として返す」ことを確かめる
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const WORDS = ["利用者", "サーバー", "データベース", "認証", "request", "とても長い名前のついた処理のまとまり", "A", "支払い", "在庫", "通知"];

function make(r: () => number): DiagramSpec | null {
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const word = () => pick(WORDS).slice(0, 2 + Math.floor(r() * 14));
  const n = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
  const type = pick(["flow", "mindmap", "timeline", "sequence", "steps", "pie", "bar", "line", "quadrant"]);
  let raw: unknown;
  if (type === "flow") {
    const count = n(2, 10);
    const nodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}`, label: word(), shape: pick(["box", "round", "diamond"]) }));
    const edges = Array.from({ length: count - 1 }, (_, i) => ({ from: `n${Math.floor(r() * (i + 1))}`, to: `n${i + 1}`, ...(r() < 0.5 ? { label: word().slice(0, 6) } : {}) }));
    raw = { type, direction: pick(["TD", "LR"]), nodes, edges };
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
  } else {
    raw = { type, xAxis: [word().slice(0, 8), word().slice(0, 8)], yAxis: [word().slice(0, 8), word().slice(0, 8)], points: Array.from({ length: n(2, 8) }, () => ({ label: word().slice(0, 12), x: r(), y: r() })) };
  }
  const parsed = DiagramSpecSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

describe("図解の描画（乱数テスト）", () => {
  it("例外で落ちず、NaN を含まず、成功なら必ず読める大きさで返る", () => {
    const r = rng(12345);
    let ok = 0;
    let ng = 0;
    for (let i = 0; i < 500; i++) {
      const spec = make(r);
      if (!spec) continue;
      const [W, H] = [[450, 470], [520, 540], [660, 540], [800, 570], [1130, 540]][Math.floor(r() * 5)];
      const res = renderSpec(spec, W, H);
      if (res.ok) {
        ok++;
        expect(res.svg).not.toMatch(/NaN|Infinity|undefined/);
        expect(res.fontSize).toBeGreaterThanOrEqual(14);
      } else {
        ng++;
        if (process.env.FUZZ_OUT) fs.appendFileSync(process.env.FUZZ_OUT, `${spec.type} ${W}x${H} ${res.error}\n`);
        expect(res.error.length).toBeGreaterThan(0);
      }
    }
    // 大半は描けること（描けないものが多すぎるなら配置が弱い）
    expect(ok).toBeGreaterThan(ng * 4);
  }, 60000);
});
