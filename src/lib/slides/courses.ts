import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// クライアント → 授業 → 回。授業ごとに全回の内容（curriculum）を持ち、回を作るときは
// その回の範囲・前の回までの要約・次の回の予定を AI に渡して、重複と方向性のずれを防ぐ

// クライアント名は全角20文字まで（ユーザーの指示、2026-11-28）。表示もこの文字数を超えたら「...」で省く
export const MAX_NAME = 20;
// 授業名は表で1行に収まるよう全角15文字まで（ユーザーの指示、2026-11-28）
export const MAX_COURSE_NAME = 15;

// 1回分の内容。topics は扱う内容、excludes は扱わない内容（任意）
export const SessionPlanSchema = z.object({
  theme: z.string().trim().max(80),
  topics: z.array(z.string().trim().min(1).max(80)).max(30),
  excludes: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});
export type SessionPlan = z.infer<typeof SessionPlanSchema>;

export const SaveCourseSchema = z.object({
  id: z.uuid().optional(),
  clientId: z.uuid(),
  name: z.string().trim().min(1, "授業名を入力してください").max(MAX_COURSE_NAME, `授業名は${MAX_COURSE_NAME}文字までにしてください`),
  language: z.string().trim().max(80).default(""),
  totalSessions: z.number().int().positive().max(200).nullable(),
  minutes: z.number().int().positive().max(600).nullable(),
  templateId: z.uuid().nullable(),
  curriculum: z.array(SessionPlanSchema).max(200),
});
export type SaveCourse = z.infer<typeof SaveCourseSchema>;

export type Course = Omit<SaveCourse, "id"> & { id: string; doneSessions: number[] };
export type Client = { id: string; name: string; courses: Course[] };

// DB の curriculum (jsonb) を検証して読む。形が崩れていたら空にする
export function parseCurriculum(value: unknown): SessionPlan[] {
  const parsed = z.array(SessionPlanSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

type Db = SupabaseClient<Database, "slideapp">;

/** 本人のクライアントと、その授業（作った回の番号つき）を名前順で返す */
export async function listClients(supabase: Db): Promise<Client[]> {
  const [{ data: clients }, { data: courses }, { data: decks }] = await Promise.all([
    supabase.from("clients").select("id, name").order("name"),
    supabase.from("courses").select("id, client_id, name, language, total_sessions, minutes, template_id, curriculum").order("name"),
    supabase.from("decks").select("course_id, session_no").not("course_id", "is", null),
  ]);
  const done = new Map<string, number[]>();
  for (const d of decks ?? []) {
    if (!d.course_id || !d.session_no) continue;
    done.set(d.course_id, [...(done.get(d.course_id) ?? []), d.session_no]);
  }
  return (clients ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    courses: (courses ?? [])
      .filter((c) => c.client_id === s.id)
      .map((c) => ({
        id: c.id,
        clientId: c.client_id,
        name: c.name,
        language: c.language,
        totalSessions: c.total_sessions,
        minutes: c.minutes,
        templateId: c.template_id,
        curriculum: parseCurriculum(c.curriculum),
        doneSessions: [...new Set(done.get(c.id) ?? [])].sort((a, b) => a - b),
      })),
  }));
}

export type ClientSummary = { id: string; name: string };

/** 本人のクライアントの名前だけを名前順で返す（作成画面では、授業は開いたときに読む） */
export async function listClientSummaries(supabase: Db): Promise<ClientSummary[]> {
  const { data } = await supabase.from("clients").select("id, name").order("name");
  return data ?? [];
}

/** 1つのクライアントの授業（作った回の番号つき）を名前順で返す */
export async function listCoursesOf(supabase: Db, clientId: string): Promise<Course[]> {
  const { data: courses } = await supabase
    .from("courses")
    .select("id, client_id, name, language, total_sessions, minutes, template_id, curriculum")
    .eq("client_id", clientId)
    .order("name");
  const ids = (courses ?? []).map((c) => c.id);
  const { data: decks } = ids.length
    ? await supabase.from("decks").select("course_id, session_no").in("course_id", ids)
    : { data: [] };
  return (courses ?? []).map((c) => ({
    id: c.id,
    clientId: c.client_id,
    name: c.name,
    language: c.language,
    totalSessions: c.total_sessions,
    minutes: c.minutes,
    templateId: c.template_id,
    curriculum: parseCurriculum(c.curriculum),
    doneSessions: [...new Set((decks ?? []).filter((d) => d.course_id === c.id && d.session_no).map((d) => d.session_no as number))].sort((x, y) => x - y),
  }));
}

/** 作った回の要約。次の回を作るときに渡す（AI を使わず、見出しの一覧から作る） */
export function summarizeDeck(sections: { heading: string; subsections?: { heading: string }[] }[]): string {
  return sections
    .map((s) => (s.subsections?.length ? `${s.heading}（${s.subsections.map((x) => x.heading).join("・")}）` : s.heading))
    .join("／");
}

/** 資料の中身（見出しと箇条書き）を、AI に読ませる文にする。長すぎるときは切る */
export function deckDetail(
  sections: { heading: string; bullets: string[]; subsections?: { heading: string; bullets: string[] }[] }[],
  max = 4000,
): string {
  const out: string[] = [];
  for (const s of sections) {
    out.push(`  ■ ${s.heading}`);
    for (const b of s.bullets) out.push(`    - ${b.trim()}`);
    for (const sub of s.subsections ?? []) {
      out.push(`    ▸ ${sub.heading}`);
      for (const b of sub.bullets) out.push(`      - ${b.trim()}`);
    }
  }
  const text = out.join("\n");
  return text.length > max ? `${text.slice(0, max)}…（以下略）` : text;
}

/** AI への指示に足す「授業の中のこの回」の説明 */
export function courseContext(args: {
  clientName: string;
  course: Pick<Course, "name" | "language" | "minutes" | "curriculum">;
  sessionNo: number;
  previous: { sessionNo: number; title: string; summary: string }[];
  // 直前の回の中身（見出しと箇条書き）。書き方・深さ・用語をそろえるために読ませる
  lastDetail?: string;
}): string {
  const { course, sessionNo } = args;
  const plan = course.curriculum[sessionNo - 1];
  const next = course.curriculum[sessionNo];
  const lines = [
    `- この資料は「${args.clientName}」の授業「${course.name}」の第${sessionNo}回で使う教材です`,
  ];
  if (course.language) lines.push(`- 言語・環境は「${course.language}」です。コード例はこれに合わせる`);
  if (course.minutes) lines.push(`- 1回の授業は${course.minutes}分です`);
  if (plan?.excludes.length) lines.push(`- この回では次の内容は扱わない: ${plan.excludes.join("、")}`);
  if (args.previous.length > 0) {
    lines.push("- 前の回までに扱った内容は次のとおり。同じ説明や同じ例を繰り返さず、用語や書き方はそろえる。必要なら復習として短く触れるだけにする");
    for (const p of args.previous) lines.push(`  - 第${p.sessionNo}回「${p.title}」: ${p.summary}`);
  }
  if (args.lastDetail) {
    lines.push("- 直前の回のスライドの中身は次のとおり。説明の深さ・言葉づかい・用語・コードの書き方をこれにそろえ、内容がつながるようにする");
    lines.push(args.lastDetail);
  }
  if (next) lines.push(`- 次の第${sessionNo + 1}回では「${next.theme}」（${next.topics.join("、")}）を扱うので、そこには踏み込まない`);
  return lines.join("\n");
}
