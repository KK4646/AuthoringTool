"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { SchoolIcon } from "@/components/TabIcons";
import {
  deleteCourseAction,
  deleteSchoolAction,
  saveCourseAction,
  saveSchoolAction,
} from "@/app/courses/actions";
import type { Course, School } from "@/lib/slides/courses";
import { buttonVariants } from "@/components/ui/button";

const inputClass =
  "w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";
// ボタンの見た目は shadcn/ui の Button と同じ（buttonVariants）
const primaryButton = buttonVariants();
const plainButton = buttonVariants({ variant: "outline" });
const dangerButton = buttonVariants({ variant: "outline", className: "border-red-600 text-red-600 hover:bg-red-50 hover:text-red-700" });

// 今開いている入力欄（学校法人の追加・名前の変更、授業の追加・編集）。一度に1つだけ開く
type Panel =
  | { kind: "school"; school?: School }
  | { kind: "course"; schoolId: string; course?: Course }
  | null;

const th = "px-4 py-3 text-left text-sm font-medium text-[var(--muted)]";
const td = "px-4 py-3 text-base break-words";

/**
 * 学校法人と授業の管理。学校法人ごとに見出しを立て、その下に請け負っている授業を表で出す
 * （履歴・編集タブと同じ表の見た目）。授業は名前と全回数だけを持ち、回ごとに資料を作る。
 * 足す・直すときは入力欄を開く。削除は入力欄の中にだけ出す（共通ルール）
 */
export function CourseManager({ schools }: { schools: School[] }) {
  const [panel, setPanel] = useState<Panel>(null);
  const editor = (target: Panel) =>
    target?.kind === "school" ? (
      <SchoolEditor key={target.school?.id ?? "new"} school={target.school} onClose={() => setPanel(null)} />
    ) : target?.kind === "course" ? (
      <CourseEditor
        key={target.course?.id ?? `new-${target.schoolId}`}
        schoolId={target.schoolId}
        course={target.course}
        onClose={() => setPanel(null)}
      />
    ) : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <button type="button" className={`w-fit ${primaryButton}`} onClick={() => setPanel({ kind: "school" })}>
          ＋ 学校法人を追加
        </button>
        {panel?.kind === "school" && !panel.school && editor(panel)}
      </div>

      {schools.length === 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-[var(--muted)]">学校法人</h2>
          <CourseTable courses={[]} empty="学校法人はありません" addSchool={() => setPanel({ kind: "school" })} />
        </section>
      )}
      {schools.map((s) => (
        <section key={s.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-lg font-bold text-[var(--accent)]">{s.name}</h2>
            <button type="button" className={plainButton} onClick={() => setPanel({ kind: "school", school: s })}>
              編集
            </button>
            <button type="button" className={plainButton} onClick={() => setPanel({ kind: "course", schoolId: s.id })}>
              ＋ 授業を追加
            </button>
          </div>
          {panel?.kind === "school" && panel.school?.id === s.id && editor(panel)}
          {panel?.kind === "course" && panel.schoolId === s.id && !panel.course && editor(panel)}
          <CourseTable
            courses={s.courses}
            empty="授業はありません"
            onAdd={() => setPanel({ kind: "course", schoolId: s.id })}
            onEdit={(c) => setPanel({ kind: "course", schoolId: s.id, course: c })}
          />
          {panel?.kind === "course" && panel.schoolId === s.id && panel.course && editor(panel)}
        </section>
      ))}
    </div>
  );
}

// 授業の表（授業名・全回数・作成済み）。作成済みの回は番号で出す
function CourseTable({
  courses,
  empty,
  onEdit,
  onAdd,
  addSchool,
}: {
  courses: Course[];
  empty: string;
  onEdit?: (c: Course) => void;
  onAdd?: () => void;
  addSchool?: () => void;
}) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b border-[var(--border)]">
            <th className={th}>授業名</th>
            <th className={`${th} w-24`}>全回数</th>
            <th className={`${th} w-[30%]`}>作成済み</th>
            <th className={`${th} w-24`}>操作</th>
          </tr>
        </thead>
        <tbody>
          {courses.length === 0 && (
            <tr>
              <td colSpan={4}>
                <EmptyState
                  icon={<SchoolIcon active size={28} />}
                  title={empty}
                  description={onAdd ? "請け負っている授業を足すと、回ごとにスライドを作れます。" : "学校法人を足し、その中に授業を足します。"}
                  action={onAdd ? { label: "＋ 授業を追加", onClick: onAdd } : addSchool ? { label: "＋ 学校法人を追加", onClick: addSchool } : undefined}
                />
              </td>
            </tr>
          )}
          {courses.map((c) => (
            <tr key={c.id} className="border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60">
              <td className={`${td} font-medium`}>{c.name}</td>
              <td className={td}>{c.totalSessions ? `${c.totalSessions}回` : "—"}</td>
              <td className={`${td} text-sm text-[var(--muted)]`}>
                {c.doneSessions.length === 0 ? "まだありません" : c.doneSessions.map((n) => `第${n}回`).join("・")}
              </td>
              <td className={td}>
                {onEdit && (
                  <button type="button" className={plainButton} onClick={() => onEdit(c)}>
                    編集
                  </button>
                )}
              </td>
            </tr>
          ))}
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

const toNumber = (text: string) => {
  const n = Number(text.trim());
  return text.trim() && Number.isInteger(n) && n > 0 ? n : null;
};

// 授業の追加・編集。持つのは授業名と全回数だけ（ほかの列は今の値をそのまま保つ）
function CourseEditor({ schoolId, course, onClose }: { schoolId: string; course?: Course; onClose: () => void }) {
  const [name, setName] = useState(course?.name ?? "");
  const [total, setTotal] = useState(course?.totalSessions ? String(course.totalSessions) : "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const res = await saveCourseAction({
        id: course?.id,
        schoolId,
        name,
        language: course?.language ?? "",
        totalSessions: toNumber(total),
        minutes: course?.minutes ?? null,
        templateId: course?.templateId ?? null,
        curriculum: course?.curriculum ?? [],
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
    <section className="flex max-w-xl flex-col gap-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-5">
      <h3 className="font-bold text-[var(--accent)]">{course ? "授業を編集" : "授業を追加"}</h3>
      <div className="grid gap-3 md:grid-cols-[1fr_8rem]">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">授業名</span>
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="例: プログラミング基礎" autoFocus />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">全回数</span>
          <input className={inputClass} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="例: 15" />
        </label>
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
          {course ? "更新" : "追加"}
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
