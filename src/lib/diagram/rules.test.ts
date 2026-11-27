import { describe, expect, it } from "vitest";
import { flowToGraph } from "./graph";
import { backPath, elbowPath } from "./orth";
import { SAMPLES } from "./samples";
import { DiagramSpecSchema } from "./spec";

// DESIGN.md の規則のうち、機械で確かめられるもの

describe("図解のデザイン規則", () => {
  const a = { x: 100, y: 50, w: 120, h: 40 };
  const b = { x: 220, y: 200, w: 120, h: 40 };

  it("流れ図の線は曲線（Q・C）を使わず、直角に折る", () => {
    for (const dir of ["TB", "LR"] as const) {
      expect(elbowPath(a, b, dir, 60, 20).d).not.toMatch(/[QCA]/);
      expect(backPath(b, a, dir, 20, 300, 60, 20).d).not.toMatch(/[QCA]/);
    }
  });

  it("戻る矢印は、同じ段の右にある箱を突き抜けない", () => {
    // エラー（左）→ 先頭へ戻る。同じ段の右に「サーバーに送る」がある
    const top = { x: 300, y: 50, w: 200, h: 40 };
    const left = { x: 150, y: 250, w: 200, h: 40 };
    const right = { x: 420, y: 250, w: 200, h: 40 };
    for (const dir of ["TB", "LR"] as const) {
      const sw = (q: typeof top) => (dir === "TB" ? q : { x: q.y, y: q.x, w: q.h, h: q.w });
      const { d } = backPath(sw(left), sw(top), dir, 20, 520, 0, 0, [top, left, right].map(sw), 40);
      // 線の各区間が right の内側を通らない
      const pts = [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
      const r = sw(right);
      for (let i = 1; i < pts.length; i++) {
        const [p, q] = [pts[i - 1], pts[i]];
        const crosses =
          Math.max(p.x, q.x) > r.x - r.w / 2 && Math.min(p.x, q.x) < r.x + r.w / 2 &&
          Math.max(p.y, q.y) > r.y - r.h / 2 && Math.min(p.y, q.y) < r.y + r.h / 2;
        expect(crosses).toBe(false);
      }
    }
  });

  it("矢印のラベルは線の上に重ねず、線のそばに置く（縦の線は右、横の線は上）", () => {
    // 縦にまっすぐ: ラベルの左端が線より右
    const v = elbowPath({ ...a, x: 100 }, { ...b, x: 100 }, "TB", 60, 20);
    expect(v.label.x - 30).toBeGreaterThan(100);
    // 上下に流れて折れる線: ラベルは横の線より上
    const h = elbowPath(a, b, "TB", 60, 20);
    expect(h.label.y + 10).toBeLessThan(125);
  });

  it("流れ図の始まり・終わり（丸）は、枠線だけにせず、ふつうの箱と同じ塗りの作りにする", () => {
    const spec = DiagramSpecSchema.parse(SAMPLES.chain);
    if (spec.type !== "flow") throw new Error("flow ではありません");
    const nodes = flowToGraph(spec).nodes;
    expect(nodes.find((n) => n.shape === "round")!.outline).toBeFalsy();
  });
});
