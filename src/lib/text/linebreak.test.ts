import { describe, expect, it } from "vitest";
import { wrapLines } from "./linebreak";

// 全角は1、半角は0.5の幅（テスト用の単純な測り方）
const w = (s: string) => [...s].reduce((n, ch) => n + (ch.charCodeAt(0) < 0x2000 ? 0.5 : 1), 0);

describe("折り返しの位置", () => {
  it("開き括弧を行末に残さず、閉じ括弧・句読点を行頭に置かない", () => {
    for (const width of [6, 7, 8, 9, 10, 11, 12]) {
      for (const text of ["これはテストです（括弧の中の説明）そして続きます。終わり、です。", "stringクラス（C++の標準）を使う", "データを送る（POST）と結果が返る。"]) {
        const lines = wrapLines(text, width, w);
        for (const line of lines) {
          expect(line.endsWith("（"), `${width} ${line}`).toBe(false);
          expect(/^[）、。」】]/.test(line), `${width} ${line}`).toBe(false);
        }
        expect(lines.join("")).toBe(text.replace(/ /g, ""));
      }
    }
  });

  it("英単語・数字と単位・カタカナ語の途中では折り返さない", () => {
    for (const width of [5, 6, 7, 8, 9, 10]) {
      const lines = wrapLines("サーバーとデータベースを使い、2011年にprotectedを学ぶ", width, w);
      const joined = lines.join("|");
      expect(joined).not.toMatch(/protec\|ted|prot\|ected|2011\|年|サー\|バー|データ\|ベース/);
    }
  });

  it("1行に入る括弧の中身は、切らずにまとめて次の行へ送る", () => {
    const lines = wrapLines("サンプルプログラム（stringクラスの利用法）", 12, w);
    expect(lines.some((l) => l.includes("（stringクラスの利用法）"))).toBe(true);
  });

  it("1行に入らない長い英単語は、文字で切ってでも収める", () => {
    const lines = wrapLines("a".repeat(40), 10, w);
    expect(lines.every((l) => w(l) <= 10 * 1.12)).toBe(true);
    expect(lines.join("")).toBe("a".repeat(40));
  });
});
