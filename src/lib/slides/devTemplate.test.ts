import { describe, expect, it } from "vitest";
import { DEV_TEMPLATE, isDevTrigger } from "./devTemplate";
import { ResearchRequestSchema } from "./types";

describe("開発用テンプレート", () => {
  it("合図は dev（前後の空白・大文字小文字は問わない）で、似た題材は対象外", () => {
    expect(isDevTrigger("dev")).toBe(true);
    expect(isDevTrigger("  DEV ")).toBe(true);
    expect(isDevTrigger("developer")).toBe(false);
    expect(isDevTrigger("")).toBe(false);
  });

  it("そのままリサーチの依頼として通る中身になっている", () => {
    expect(ResearchRequestSchema.safeParse(DEV_TEMPLATE).success).toBe(true);
  });
});
