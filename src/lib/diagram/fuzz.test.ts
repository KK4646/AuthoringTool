import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { renderSpec } from "./render";
import { make, rng } from "./fuzzSpecs";
import { HTML_ONLY_TYPES } from "./spec";

// 乱数で作った大量のデータを流し、「例外で落ちない・NaN の座標が出ない・失敗は失敗として返す」ことを確かめる
describe("図解の描画（乱数テスト）", () => {
  it("例外で落ちず、NaN を含まず、成功なら必ず読める大きさで返る", () => {
    const r = rng(12345);
    let ok = 0;
    let ng = 0;
    for (let i = 0; i < 500; i++) {
      const spec = make(r);
      if (!spec || HTML_ONLY_TYPES.includes(spec.type)) continue; // HTML 版だけの種類は、Chrome 側で確かめる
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
