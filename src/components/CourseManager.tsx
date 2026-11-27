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
  "rounded-full bg-[var(--accent)] px-5 py-1.5 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50";
const plainButton =
  "rounded-full border border-[var(--border)] px-4 py-1.5 text-sm transition-transform hover:border-[var(--accent)] active:scale-95 disabled:opacity-50";
const dangerButton =
  "rounded-full border border-red-600 px-4 py-1.5 text-sm text-red-600 transition-transform active:scale-95 disabled:opacity-50";

type TemplateOption = { id: string; name: string };

/**
 * 学校法人と授業の管理。学校法人の下に授業を並べ、授業ごとに全回の内容（カリキュラム）を入れる。
 * 削除は「編集」を開いた中にだけ出す（共通ルール）
 */
export function CourseManager({ schools, templates }: { schools: School[]; templates: TemplateOption[] }) {
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function addSchool() {
    setError("");
    startTransition(async () => {
      const res = await saveSchoolAction(newName);
      if (res.error) setError(res.error);
      else setNewName("");
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-xl flex-col gap-2">
        <span className="text-sm font-medium">学校法人を追加</span>
        <div className="flex gap-2">
          <input className={inputClass} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="例: 〇〇学園" />
          <button type="button" className={`shrink-0 ${primaryButton}`} disabled={isPending || !newName.trim()} onClick={addSchool}>
            追加
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {schools.length === 0 && <p className="text-sm text-[var(--muted)]">まだ学校法人がありません。</p>}
      {schools.map((s) => (
        <SchoolCard key={s.id} school={s} templates={templates} />
      ))}
    </div>
  );
}

function SchoolCard({ school, templates }: { school: School; templates: TemplateOption[] }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(school.name);
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const res = await saveSchoolAction(name, school.id);
      if (res.error) setError(res.error);
      else setEditing(false);
    });
  }

  function remove() {
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteSchoolAction(school.id);
      if (res.error) setError(res.error);
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 p-4 md:p-5">
      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-48 flex-1">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button type="button" className={dangerButton} disabled={isPending} onClick={() => setConfirming(true)}>
            削除
          </button>
          <button
            type="button"
            className={plainButton}
            onClick={() => {
              setEditing(false);
              setName(school.name);
            }}
          >
            キャンセル
          </button>
          <button type="button" className={primaryButton} disabled={isPending || !name.trim()} onClick={save}>
            更新
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-lg font-bold text-[var(--accent)]">{school.name}</h2>
          <button type="button" className={plainButton} onClick={() => setEditing(true)}>
            編集
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {school.courses.map((c) => (
        <CourseRow key={c.id} course={c} templates={templates} />
      ))}
      {school.courses.length === 0 && !adding && <p className="text-sm text-[var(--muted)]">まだ授業がありません。</p>}

      {adding ? (
        <CourseEditor schoolId={school.id} templates={templates} onClose={() => setAdding(false)} />
      ) : (
        <button type="button" className={`w-fit ${plainButton} bg-[var(--background)]`} onClick={() => setAdding(true)}>
          ＋ 授業を追加
        </button>
      )}

      {confirming && (
        <ConfirmDialog
          message={`学校法人「${school.name}」と、その授業${school.courses.length}件を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}

function CourseRow({ course, templates }: { course: Course; templates: TemplateOption[] }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <CourseEditor schoolId={course.schoolId} course={course} templates={templates} onClose={() => setEditing(false)} />;

  const total = course.totalSessions ?? course.curriculum.length;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--accent)]/30 bg-[var(--background)] p-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold">{course.name}</span>
        <span className="text-sm text-[var(--muted)]">
          {[course.language, total ? `全${total}回` : "", course.minutes ? `${course.minutes}分` : "", `作成済み ${course.doneSessions.length}回`]
            .filter(Boolean)
            .join("・")}
        </span>
      </div>
      <button type="button" className={plainButton} onClick={() => setEditing(true)}>
        編集
      </button>
    </div>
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
  course,
  templates,
  onClose,
}: {
  schoolId: string;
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
    });
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[var(--accent)] bg-[var(--background)] p-4">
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
          <div key={p.key} className="flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3">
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
    </div>
  );
}
