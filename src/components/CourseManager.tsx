"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { OriginalDropdown } from "@/components/OriginalDropdown";
import {
  deleteCourseAction,
  deleteSchoolAction,
  saveCourseAction,
  saveSchoolAction,
} from "@/app/courses/actions";
import type { Course, School } from "@/lib/slides/courses";

const inputClass =
  "w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]";
const primaryButton =
  "rounded-lg bg-[var(--accent)] px-5 py-1.5 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50";
const plainButton =
  "rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform hover:border-[var(--accent)] active:scale-95 disabled:opacity-50";
const smallButton =
  "rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs transition-transform hover:border-[var(--accent)] active:scale-95";
const dangerButton =
  "rounded-lg border border-red-600 px-4 py-1.5 text-sm text-red-600 transition-transform active:scale-95 disabled:opacity-50";

type TemplateOption = { id: string; name: string };

// 今開いている入力欄（学校法人の追加・名前の変更、授業の追加・編集）。一度に1つだけ開く
type Panel =
  | { kind: "school"; school?: School }
  | { kind: "course"; schoolId: string; course?: Course }
  | null;

const th = "px-3 py-2.5 text-left text-sm font-medium text-[var(--muted)]";
const td = "px-3 py-3 align-top text-sm break-words";

/**
 * 学校法人と授業の管理。一覧の表と、授業ごとの全回の内容の表を常に出す（空でも表と見出しは出す）。
 * 足す・直すときは表の下に入力欄を開く。削除は入力欄の中にだけ出す（共通ルール）
 */
export function CourseManager({ schools, templates }: { schools: School[]; templates: TemplateOption[] }) {
  const [panel, setPanel] = useState<Panel>(null);
  const courses = schools.flatMap((s) => s.courses.map((c) => ({ school: s, course: c })));

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex-1 text-lg font-bold">学校法人と授業</h2>
          <button type="button" className={primaryButton} onClick={() => setPanel({ kind: "school" })}>
            ＋ 学校法人を追加
          </button>
        </div>
        <div className="overflow-hidden rounded-lg border border-[var(--accent)]/30">
          <table className="w-full table-fixed border-collapse">
            <thead className="bg-[var(--accent)]/10">
              <tr>
                <th className={`${th} w-[22%]`}>学校法人</th>
                <th className={th}>授業</th>
                <th className={`${th} hidden md:table-cell`}>言語・環境</th>
                <th className={`${th} hidden w-20 md:table-cell`}>全回数</th>
                <th className={`${th} hidden w-20 md:table-cell`}>1回</th>
                <th className={`${th} w-24`}>作成済み</th>
                <th className={`${th} w-24`}>操作</th>
              </tr>
            </thead>
            <tbody>
              {schools.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-[var(--muted)]">
                    学校法人はありません
                  </td>
                </tr>
              )}
              {schools.map((s) => {
                const rows = Math.max(1, s.courses.length);
                const schoolCell = (
                  <td rowSpan={rows} className={`${td} border-r border-[var(--border)]`}>
                    <div className="flex flex-col items-start gap-2">
                      <span className="font-semibold">{s.name}</span>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={smallButton} onClick={() => setPanel({ kind: "school", school: s })}>
                          編集
                        </button>
                        <button type="button" className={smallButton} onClick={() => setPanel({ kind: "course", schoolId: s.id })}>
                          ＋ 授業
                        </button>
                      </div>
                    </div>
                  </td>
                );
                if (s.courses.length === 0) {
                  return (
                    <tr key={s.id} className="border-t border-[var(--border)]">
                      {schoolCell}
                      <td colSpan={6} className={`${td} text-[var(--muted)]`}>
                        授業はありません
                      </td>
                    </tr>
                  );
                }
                return s.courses.map((c, i) => (
                  <tr key={c.id} className="border-t border-[var(--border)]">
                    {i === 0 && schoolCell}
                    <td className={`${td} font-medium`}>{c.name}</td>
                    <td className={`${td} hidden md:table-cell`}>{c.language || "—"}</td>
                    <td className={`${td} hidden md:table-cell`}>{(c.totalSessions ?? c.curriculum.length) || "—"}</td>
                    <td className={`${td} hidden md:table-cell`}>{c.minutes ? `${c.minutes}分` : "—"}</td>
                    <td className={td}>{c.doneSessions.length}回</td>
                    <td className={td}>
                      <button type="button" className={smallButton} onClick={() => setPanel({ kind: "course", schoolId: s.id, course: c })}>
                        編集
                      </button>
                    </td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
        </div>
      </section>

      {panel?.kind === "school" && <SchoolEditor key={panel.school?.id ?? "new"} school={panel.school} onClose={() => setPanel(null)} />}
      {panel?.kind === "course" && (
        <CourseEditor
          key={panel.course?.id ?? `new-${panel.schoolId}`}
          schoolId={panel.schoolId}
          schoolName={schools.find((s) => s.id === panel.schoolId)?.name ?? ""}
          course={panel.course}
          templates={templates}
          onClose={() => setPanel(null)}
        />
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">全回の内容</h2>
        {courses.length === 0 && <CurriculumTable plans={[]} done={[]} />}
        {courses.map(({ school, course }) => (
          <div key={course.id} className="flex flex-col gap-2">
            <h3 className="font-semibold text-[var(--accent)]">
              {school.name}／{course.name}
            </h3>
            <CurriculumTable plans={course.curriculum} done={course.doneSessions} total={course.totalSessions} />
          </div>
        ))}
      </section>
    </div>
  );
}

// 授業の全回の内容の表。全回数が内容より多ければ、まだ内容の無い回も行として出す
function CurriculumTable({ plans, done, total }: { plans: Course["curriculum"]; done: number[]; total?: number | null }) {
  const count = Math.max(total ?? 0, plans.length);
  return (
    <div className="overflow-hidden rounded-lg border border-[var(--accent)]/30">
      <table className="w-full table-fixed border-collapse">
        <thead className="bg-[var(--accent)]/10">
          <tr>
            <th className={`${th} w-20`}>回</th>
            <th className={`${th} w-[24%]`}>テーマ</th>
            <th className={th}>扱う内容</th>
            <th className={`${th} hidden md:table-cell`}>扱わない内容</th>
            <th className={`${th} w-20`}>作成</th>
          </tr>
        </thead>
        <tbody>
          {count === 0 && (
            <tr>
              <td colSpan={5} className="px-3 py-8 text-center text-sm text-[var(--muted)]">
                {total === undefined ? "授業はありません" : "全回の内容はまだありません"}
              </td>
            </tr>
          )}
          {Array.from({ length: count }, (_, i) => {
            const p = plans[i];
            return (
              <tr key={i} className="border-t border-[var(--border)]">
                <td className={`${td} font-semibold text-[var(--accent)]`}>第{i + 1}回</td>
                <td className={td}>{p?.theme || "—"}</td>
                <td className={td}>{p?.topics.length ? p.topics.join("、") : "—"}</td>
                <td className={`${td} hidden text-[var(--muted)] md:table-cell`}>{p?.excludes.length ? p.excludes.join("、") : "—"}</td>
                <td className={td}>{done.includes(i + 1) ? "✓ 済み" : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// 学校法人の追加・名前の変更。削除は名前の変更を開いた中にだけ出す
function SchoolEditor({ school, onClose }: { school?: School; onClose: () => void }) {
  const [name, setName] = useState(school?.name ?? "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const res = await saveSchoolAction(name, school?.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  function remove() {
    if (!school) return;
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteSchoolAction(school.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  return (
    <section className="flex max-w-xl flex-col gap-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-5">
      <h2 className="font-bold text-[var(--accent)]">{school ? "学校法人を編集" : "学校法人を追加"}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">学校法人名</span>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="例: 〇〇学園" autoFocus />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {school && (
          <button type="button" className={`mr-auto ${dangerButton}`} disabled={isPending} onClick={() => setConfirming(true)}>
            削除
          </button>
        )}
        <button type="button" className={plainButton} onClick={onClose}>
          キャンセル
        </button>
        <button type="button" className={primaryButton} disabled={isPending || !name.trim()} onClick={save}>
          {school ? "更新" : "追加"}
        </button>
      </div>
      {confirming && school && (
        <ConfirmDialog
          message={`学校法人「${school.name}」と、その授業${school.courses.length}件を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}

// カリキュラムの1行（画面の入力中の形。扱う内容・扱わない内容は1行に1つ）
type PlanInput = { key: number; theme: string; topics: string; excludes: string };

const toLines = (text: string) =>
  text
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);

const toNumber = (text: string) => {
  const n = Number(text.trim());
  return text.trim() && Number.isInteger(n) && n > 0 ? n : null;
};

function CourseEditor({
  schoolId,
  schoolName,
  course,
  templates,
  onClose,
}: {
  schoolId: string;
  schoolName: string;
  course?: Course;
  templates: TemplateOption[];
  onClose: () => void;
}) {
  const [name, setName] = useState(course?.name ?? "");
  const [language, setLanguage] = useState(course?.language ?? "");
  const [total, setTotal] = useState(course?.totalSessions ? String(course.totalSessions) : "");
  const [minutes, setMinutes] = useState(course?.minutes ? String(course.minutes) : "");
  const [templateId, setTemplateId] = useState(course?.templateId ?? "");
  const [plans, setPlans] = useState<PlanInput[]>(
    (course?.curriculum.length ? course.curriculum : [{ theme: "", topics: [], excludes: [] }]).map((p, i) => ({
      key: i,
      theme: p.theme,
      topics: p.topics.join("\n"),
      excludes: p.excludes.join("\n"),
    })),
  );
  const [nextKey, setNextKey] = useState(plans.length);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function update(key: number, patch: Partial<PlanInput>) {
    setPlans((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  }

  function save() {
    setError("");
    startTransition(async () => {
      const res = await saveCourseAction({
        id: course?.id,
        schoolId,
        name,
        language,
        totalSessions: toNumber(total),
        minutes: toNumber(minutes),
        templateId: templateId || null,
        curriculum: plans.map((p) => ({ theme: p.theme.trim(), topics: toLines(p.topics), excludes: toLines(p.excludes) })),
      });
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  function remove() {
    if (!course) return;
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteCourseAction(course.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-5">
      <h2 className="font-bold text-[var(--accent)]">
        {schoolName}／{course ? "授業を編集" : "授業を追加"}
      </h2>
      <div className="grid max-w-xl gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm md:col-span-2">
          <span className="font-medium">授業名</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="例: プログラミング基礎" />
        </label>
        <label className="flex flex-col gap-1 text-sm md:col-span-2">
          <span className="font-medium">言語・環境</span>
          <input className={inputClass} value={language} onChange={(e) => setLanguage(e.target.value)} placeholder="例: Python 3／VS Code" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">全回数</span>
          <input className={inputClass} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="例: 15" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">1回の時間（分）</span>
          <input className={inputClass} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="例: 90" />
        </label>
        <div className="flex flex-col gap-1 text-sm md:col-span-2">
          <span className="font-medium">1回の流れ（テンプレート）</span>
          <OriginalDropdown
            value={templateId}
            onChange={setTemplateId}
            options={[{ value: "", label: "使わない" }, ...templates.map((t) => ({ value: t.id, label: t.name }))]}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <span className="text-sm font-medium">全回の内容</span>
        {plans.map((p, i) => (
          <div key={p.key} className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
            <div className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-sm font-semibold text-[var(--accent)]">第{i + 1}回</span>
              <input className={inputClass} value={p.theme} onChange={(e) => update(p.key, { theme: e.target.value })} placeholder="テーマ（例: 条件分岐）" />
              <button
                type="button"
                aria-label={`第${i + 1}回を取り除く`}
                disabled={plans.length === 1}
                onClick={() => setPlans((list) => list.filter((x) => x.key !== p.key))}
                className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs transition-transform active:scale-95 disabled:opacity-30"
              >
                ×
              </button>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <textarea
                className={`${inputClass} min-h-20`}
                value={p.topics}
                onChange={(e) => update(p.key, { topics: e.target.value })}
                placeholder={"扱う内容（1行に1つ）\n例: if\nelse"}
              />
              <textarea
                className={`${inputClass} min-h-20`}
                value={p.excludes}
                onChange={(e) => update(p.key, { excludes: e.target.value })}
                placeholder={"扱わない内容（任意・1行に1つ）\n例: match文"}
              />
            </div>
          </div>
        ))}
        <button
          type="button"
          className={`w-fit ${plainButton}`}
          onClick={() => {
            setPlans((list) => [...list, { key: nextKey, theme: "", topics: "", excludes: "" }]);
            setNextKey((k) => k + 1);
          }}
        >
          ＋ 回を追加
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {course && (
          <button type="button" className={`mr-auto ${dangerButton}`} disabled={isPending} onClick={() => setConfirming(true)}>
            削除
          </button>
        )}
        <button type="button" className={plainButton} onClick={onClose}>
          キャンセル
        </button>
        <button type="button" className={primaryButton} disabled={isPending || !name.trim()} onClick={save}>
          {course ? "更新" : "保存"}
        </button>
      </div>

      {confirming && course && (
        <ConfirmDialog
          message={`授業「${course.name}」を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
