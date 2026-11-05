import { describe, expect, it } from "vitest";
import { breaksOf, rowsOf, splitRunsAt } from "./wrap";

describe("スライドの折り返し", () => {
  it("色の印は文字として数えず、折り返しの位置は印を除いた文字で決める", () => {
    const text = "protectedは[[yellow|子クラス]]まで使える（継承関係）ためのものです";
    const breaks = breaksOf(text, 1.6, 20);
    expect(breaks.length).toBeGreaterThan(0);
    const runs = splitRunsAt(text, breaks);
    // 色のついた部分は色を保ったまま分かれる／つなぎ直すと元の文字になる
    expect(runs.map((r) => r.text).join("")).toBe(text.replace("[[yellow|", "").replace("]]", ""));
    expect(runs.some((r) => r.color)).toBe(true);
    expect(runs.filter((r) => r.br).length).toBe(breaks.length);
  });

  it("途中で折り返さない語は、折り返しの位置で切れない", () => {
    const text = "サンプルプログラム（stringクラスの利用法）を作る";
    for (const avail of [1.5, 2, 2.5, 3, 4]) {
      const runs = splitRunsAt(text, breaksOf(text, avail, 20));
      const lines: string[] = [];
      for (const r of runs) {
        if (r.br || lines.length === 0) lines.push(r.text);
        else lines[lines.length - 1] += r.text;
      }
      for (const l of lines) {
        expect(l.endsWith("（")).toBe(false);
        expect(l.startsWith("）")).toBe(false);
        expect(l).not.toMatch(/stri$|^ngクラス/);
      }
    }
  });

  it("短ければ折り返さず1行", () => {
    expect(rowsOf("短い", 5, 20)).toBe(1);
  });
});
