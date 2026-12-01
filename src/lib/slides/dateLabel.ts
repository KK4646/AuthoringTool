import { jstDateString, todayJst } from "@/lib/date";

/**
 * 一覧に出す作成日。今年のものは「12月1日」、昨年以前は「2025年12月1日」。時刻は出さない（ユーザーの指示、2026-12-01）。
 * today は "YYYY-MM-DD"（テストで日付を固定するため。ふだんは日本時間の今日）
 */
export function createdDateLabel(iso: string, today: string = todayJst()): string {
  const [y, m, d] = jstDateString(iso).split("-").map(Number);
  const md = `${m}月${d}日`;
  return String(y) === today.slice(0, 4) ? md : `${y}年${md}`;
}
