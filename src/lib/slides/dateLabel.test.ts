import { describe, expect, it } from "vitest";
import { createdDateLabel } from "./dateLabel";

describe("createdDateLabel", () => {
  it("今年のものは月と日だけ", () => {
    expect(createdDateLabel("2026-12-01T03:00:00Z", "2026-12-01")).toBe("12月1日");
  });
  it("昨年以前のものは年も入れる", () => {
    expect(createdDateLabel("2025-03-09T03:00:00Z", "2026-12-01")).toBe("2025年3月9日");
  });
  it("日本時間で数える（UTC では前年の大みそかでも、日本時間で元日なら今年）", () => {
    expect(createdDateLabel("2025-12-31T16:00:00Z", "2026-01-05")).toBe("1月1日");
  });
});
