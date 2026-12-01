"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { InlineEditable } from "@/components/InlineEditable";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { ClientIcon } from "@/components/TabIcons";
import {
  deleteClientAction,
  deleteCourseAction,
  saveCourseAction,
  saveClientAction,
} from "@/app/clients/actions";
import { MAX_COURSE_NAME, MAX_NAME, TERMS, termLabel, termPlans, termSessions, type Client, type Course, type SessionPlan, type Term } from "@/lib/slides/courses";
import { Modal } from "@/components/Modal";
import { buttonVariants } from "@/components/ui/button";

const inputClass =
  "w-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-base outline-none md:text-sm transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";
// ボタンの見た目は shadcn/ui の Button と同じ（buttonVariants）
const primaryButton = buttonVariants();
const plainButton = buttonVariants({ variant: "outline" });
const dangerButton = buttonVariants({ variant: "outline", className: "border-red-600 text-red-600 hover:bg-red-50 hover:text-red-700" });

// 今開いている入力欄（クライアントの追加・名前の変更、授業の追加・編集）。一度に1つだけ開く
type Panel =
  | { kind: "client"; client?: Client }
  | { kind: "course"; clientId: string; course?: Course }
  | null;

// 見出しの行は枠・背景なしで、下線だけ。見出しの文字は太字で濃くして目立たせる（ユーザーの指示、2026-11-28）
// 見出しの文字は、下の行の縦線のすぐ右から始める（左の余白を小さく。ユーザーの指示）
const th = "pl-1.5 pr-4 py-3 text-left text-sm font-bold text-[var(--foreground)]";
// 表の見た目：見出しの下に下線、本体の上下だけに線を引く（左右の外枠は無し）。本体の列ごとに縦線を引く
const tableBox = "[&_tbody]:border-y [&_tbody]:border-[var(--border)] [&_tbody]:bg-[var(--surface)] [&_td+td]:border-l [&_td+td]:border-[var(--border)]";
const td = "px-4 py-3 text-base break-words";

/**
 * クライアントと授業の管理。クライアントごとに見出しを立て、その下に請け負っている授業を表で出す
 * （履歴・編集タブと同じ表の見た目）。授業は名前と全回数だけを持ち、回ごとに資料を作る。
 * 足す・直すときは入力欄を開く。削除は入力欄の中にだけ出す（共通ルール）
 */
// single: クライアント1件の画面（/clients/[id]）。画面の見出しとクライアントの追加は出さず、クライアント名を画面の見出しにする
export function CourseManager({ clients, title = "", single = false }: { clients: Client[]; title?: string; single?: boolean }) {
  const [panel, setPanel] = useState<Panel>(null);
  // 授業を足している途中のクライアント（その表の一番下に入力の行を出す）
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const editor = (target: Panel) =>
    target?.kind === "client" ? (
      <ClientEditor key={target.client?.id ?? "new"} client={target.client} onClose={() => setPanel(null)} />
    ) : null;

  return (
    <div className="flex flex-col gap-8">
      {/* 画面全体への操作（クライアントの追加）は、見出しと同じ行の右端に置く */}
      {!single && (
      <div className="flex flex-col gap-3">
        <PageHeader
          title={title}
          actions={
            <button type="button" className={primaryButton} onClick={() => setPanel({ kind: "client" })}>
              ＋ クライアントを追加
            </button>
          }
        />
        {panel?.kind === "client" && !panel.client && editor(panel)}
      </div>
      )}

      {!single && clients.length === 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-[var(--muted)]">クライアント</h2>
          <CourseTable courses={[]} empty="クライアントはありません" addClient={() => setPanel({ kind: "client" })} />
        </section>
      )}
      {clients.map((s) => (
        <section key={s.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ClientHeading client={s} large={single} />
            {/* 授業の追加は表の右上（見出しの行の右端）に置く。押すと表の一番下に新しい行が出て、そのまま打てる */}
            <button
              type="button"
              disabled={addingFor === s.id}
              onClick={() => setAddingFor(s.id)}
              className={primaryButton}
            >
              ＋ 授業を追加
            </button>
          </div>
          <CourseTable
            courses={s.courses}
            empty="授業はありません"
            adding={addingFor === s.id ? { clientId: s.id, done: () => setAddingFor(null) } : undefined}
          />
        </section>
      ))}
    </div>
  );
}

/**
 * クライアントタブの最初の画面。クライアントの一覧の表（名前・授業の数・作った資料の数）。
 * 名前を押すとそのクライアントの授業の表へ行き、名前の右の空き（セル）を押すとその場で直せる
 */
export function ClientList({ clients }: { clients: Client[] }) {
  const [adding, setAdding] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const selection = useSelection(clients.map((c) => c.id), tableRef);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <PageHeader
          title="クライアント"
          actions={
            <button type="button" className={primaryButton} disabled={adding} onClick={() => setAdding(true)}>
              ＋ クライアントを追加
            </button>
          }
        />
      </div>
      <div ref={tableRef} className="relative">
        <SelectionBar
          count={selection.count}
          what="クライアント（とその授業）"
          onDelete={() => deleteAll(selection.ids(), deleteClientAction, selection.clear)}
        />
        <table className={`w-full border-collapse ${tableBox}`}>
          <thead className="[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-[var(--background)]">
            <tr className="border-b border-[var(--border)]">
              {/* 名前の列は20文字が入る幅に固定し、余った幅は右端の空きの列に回す（名前と数の間を空けすぎない） */}
              <th className="w-12 px-4">
                <Checkbox checked={selection.allState} onCheckedChange={selection.toggleAll} disabled={clients.length === 0} aria-label="クライアントをすべて選ぶ" />
              </th>
              <th className={`${th} w-96`}>クライアント名</th>
              <th className={`${th} w-28`}>授業</th>
              <th className={`${th} w-32`}>作った資料</th>
              <th aria-hidden className={th} />
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && !adding && (
              <tr>
                <td colSpan={5}>
                  <EmptyState
                    icon={<ClientIcon active size={28} />}
                    title="クライアントはありません"
                    description="請け負っている学校や会社をクライアントとして足し、その中に授業を足します。"
                    action={{ label: "＋ クライアントを追加", onClick: () => setAdding(true) }}
                  />
                </td>
              </tr>
            )}
            {clients.map((c) => (
              <tr
                key={c.id}
                className={`border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60 ${selection.has(c.id) ? "bg-[var(--accent)]/5" : ""}`}
              >
                <td className="px-4 py-3">
                  <Checkbox checked={selection.has(c.id)} onCheckedChange={() => selection.toggle(c.id)} aria-label={`「${c.name}」を選ぶ`} />
                </td>
                <td className={`${td} font-bold`}>
                  {/* 名前を押すとそのクライアントのページへ（「開く」ボタンは廃止。ユーザーの指示、2026-11-28） */}
                  <ClientNameCell client={c} />
                </td>
                <td className={`${td} text-right tabular-nums`}>
                  <span className="text-xl font-semibold">{c.courses.length}</span>
                  <span className="ml-0.5 text-sm text-[var(--muted)]">件</span>
                </td>
                <td className={`${td} text-right tabular-nums`}>
                  <span className="text-xl font-semibold">{c.courses.reduce((n, k) => n + k.doneSessions.first.length + k.doneSessions.second.length, 0)}</span>
                  <span className="ml-0.5 text-sm text-[var(--muted)]">件</span>
                </td>
                <td aria-hidden />
              </tr>
            ))}
            {/* 「＋ クライアントを追加」を押すと、別の入力画面を出さず、表の一番下に1行足してその場で名前を打つ */}
            {adding && <NewClientRow onDone={() => setAdding(false)} />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 一覧の表のクライアント名。セルを押してその場で直せる（失敗したときだけ知らせる）
function ClientNameCell({ client }: { client: Client }) {
  const [, startTransition] = useTransition();
  return (
    <InlineEditable
      maxChars={MAX_NAME}
      href={`/clients/${client.id}`}
      value={client.name}
      label="クライアント名"
      onSave={(next) =>
        new Promise<boolean>((resolve) =>
          startTransition(async () => {
            const res = await saveClientAction(next, client.id);
            if (res.error) toast.error(res.error);
            resolve(!res.error);
          }),
        )
      }
    />
  );
}

// 表の行を選ぶ状態。個別に選ぶ・全部を選ぶ／外す。ids が変わったら、無くなった行の選択は数えない
function useSelection(ids: string[], ref: React.RefObject<HTMLDivElement | null>) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // 表（この ref の中）の外を押したら、選択をすべて外す。確認ダイアログの中を押したときは外さない
  const active = selected.size > 0;
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || ref.current?.contains(target) || target.closest('[role="alertdialog"]')) return;
      setSelected(new Set());
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [active, ref]);
  const count = ids.filter((id) => selected.has(id)).length;
  const all = ids.length > 0 && count === ids.length;
  return {
    count,
    has: (id: string) => selected.has(id),
    toggle: (id: string) =>
      setSelected((cur) => {
        const next = new Set(cur);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    // 全部を選ぶ四角：全部選んでいれば外し、そうでなければ全部選ぶ。一部だけのときは横棒の印
    allState: (all ? true : count > 0 ? "indeterminate" : false) as boolean | "indeterminate",
    toggleAll: () => setSelected(all ? new Set() : new Set(ids)),
    ids: () => ids.filter((id) => selected.has(id)),
    clear: () => setSelected(new Set()),
  };
}

// 選んでいる件数と、選んだ行への操作（削除）の吹き出し。行を選んでいるときだけ、表の上の端に影付きで浮かべて重ねる
// （表の位置は動かさない。ユーザーの指示）。削除は確認ダイアログを挟む
function SelectionBar({ count, what, onDelete }: { count: number; what: string; onDelete: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  if (count === 0) return null;
  return (
    <>
      <div className="animate-in fade-in absolute -top-5 left-14 z-20 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1.5 pr-1.5 pl-4 shadow-xl duration-150">
        <span className="text-sm font-semibold whitespace-nowrap">{count}件を選択中</span>
        <button
          type="button"
          disabled={isPending}
          onClick={() => setConfirming(true)}
          aria-label="選んだ行を削除"
          title="削除"
          className={buttonVariants({ variant: "destructive", size: "icon-sm" })}
        >
          <Trash2 aria-hidden />
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          message={`選んだ${what}${count}件を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
          onConfirm={() => {
            setConfirming(false);
            startTransition(onDelete);
          }}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  );
}

async function deleteAll(ids: string[], remove: (id: string) => Promise<{ error?: string }>, done: () => void) {
  for (const id of ids) {
    const res = await remove(id);
    if (res.error) {
      toast.error(res.error);
      break;
    }
  }
  done();
}

// 授業の表（授業名・全回数・作成済み）。作成済みの回は番号で出す
function CourseTable({
  courses,
  empty,
  addClient,
  adding,
}: {
  courses: Course[];
  empty: string;
  addClient?: () => void;
  // 授業を足している途中なら、表の一番下に入力の行を出す
  adding?: { clientId: string; done: () => void };
}) {
  const tableRef = useRef<HTMLDivElement>(null);
  const selection = useSelection(courses.map((c) => c.id), tableRef);
  return (
    <div ref={tableRef} className="relative">
      <SelectionBar count={selection.count} what="授業" onDelete={() => deleteAll(selection.ids(), deleteCourseAction, selection.clear)} />
      <table className={`w-full border-collapse ${tableBox}`}>
        <thead className="[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-[var(--background)]">
          <tr className="border-b border-[var(--border)]">
            <th className="w-12 px-4">
              <Checkbox checked={selection.allState} onCheckedChange={selection.toggleAll} disabled={courses.length === 0} aria-label="授業をすべて選ぶ" />
            </th>
            {/* 授業名は全角15文字まで1行で入る幅 */}
            <th className={`${th} w-80`}>授業名</th>
            <th className={`${th} w-24`}>前期</th>
            <th className={`${th} w-24`}>後期</th>
            <th className={`${th} w-36`}>回のタイトル</th>
            <th className={th}>作成済み</th>
          </tr>
        </thead>
        <tbody>
          {courses.length === 0 && !adding && (
            <tr>
              <td colSpan={6}>
                <EmptyState
                  icon={<ClientIcon active size={28} />}
                  title={empty}
                  description={addClient ? "クライアントを足し、その中に授業を足します。" : "下の「＋ 授業を追加」で、請け負っている授業を足すと、回ごとにスライドを作れます。"}
                  action={addClient ? { label: "＋ クライアントを追加", onClick: addClient } : undefined}
                />
              </td>
            </tr>
          )}
          {courses.map((c) => (
            <CourseRow key={c.id} course={c} selected={selection.has(c.id)} onToggle={() => selection.toggle(c.id)} />
          ))}
          {adding && <NewCourseRow clientId={adding.clientId} onDone={adding.done} />}
        </tbody>
      </table>
    </div>
  );
}

/**
 * クライアント名の見出し。名前を押すとその場で直せる（InlineEditable）。
 * Enter で確定、Esc で取り消す
 */
function ClientHeading({ client, large = false }: { client: Client; large?: boolean }) {
  const [, startTransition] = useTransition();

  function save(next: string) {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await saveClientAction(next, client.id);
        // 成功したときの通知は出さない（直した文字がそのまま見えているため。ユーザーの指示）。失敗だけ知らせる
        if (res.error) toast.error(res.error);
        resolve(!res.error);
      }),
    );
  }

  return (
    <h2 className={`mr-auto font-bold ${large ? "text-2xl tracking-tight" : "text-lg text-[var(--accent)]"}`}>
      <InlineEditable value={client.name} onSave={save} label="クライアント名" maxChars={MAX_NAME} />
    </h2>
  );
}

// 「20回」「２０」などから数字だけを読む。数字が無ければ null
function readCount(text: string): number | null {
  const n = Number(text.replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10)).replace(/[^0-9]/g, ""));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * 授業の1行。授業名と前期・後期の回数は、押すとその場で直せる（Enter で確定、Esc で取り消し）。
 * 回ごとのタイトルは「タイトルを入れる」で開く画面で入れる
 */
function CourseRow({ course, selected, onToggle }: { course: Course; selected: boolean; onToggle: () => void }) {
  const [, startTransition] = useTransition();
  const [editingTitles, setEditingTitles] = useState(false);

  // 変えた列だけを差し替えて保存する（ほかの列は今の値のまま）
  function save(patch: Partial<Pick<Course, "name" | "firstSessions" | "secondSessions" | "curriculum" | "curriculumSecond">>) {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await saveCourseAction({
          id: course.id,
          clientId: course.clientId,
          name: course.name,
          language: course.language,
          firstSessions: course.firstSessions,
          secondSessions: course.secondSessions,
          minutes: course.minutes,
          templateId: course.templateId,
          curriculum: course.curriculum,
          curriculumSecond: course.curriculumSecond,
          ...patch,
        });
        if (res.error) toast.error(res.error);
        resolve(!res.error);
      }),
    );
  }

  const countCell = (t: Term) => {
    const value = t === "first" ? course.firstSessions : course.secondSessions;
    return (
      <td className={`${td} text-right tabular-nums whitespace-nowrap`}>
        <span className="inline-flex justify-end">
          <InlineEditable
            value={value ? String(value) : ""}
            display={value ? String(value) : "—"}
            // 数字は大きく、「回」は小さめにして直す欄の外に付ける（直している間も「回」は残る）
            className="text-xl font-semibold"
            suffix={value ? <span className="-ml-1 text-sm text-[var(--muted)]">回</span> : null}
            onSave={(text) => {
              const n = readCount(text);
              if (n === null) return false;
              return save(t === "first" ? { firstSessions: n } : { secondSessions: n });
            }}
            label={`${termLabel(t)}の回数`}
            inputMode="numeric"
          />
        </span>
      </td>
    );
  };

  const done = TERMS.filter((t) => course.doneSessions[t.key].length > 0)
    .map((t) => `${t.label} ${course.doneSessions[t.key].map((n) => `第${n}回`).join("・")}`)
    .join(" ／ ");

  return (
    <tr className={`border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60 ${selected ? "bg-[var(--accent)]/5" : ""}`}>
      <td className="px-4 py-3">
        <Checkbox checked={selected} onCheckedChange={onToggle} aria-label={`「${course.name}」を選ぶ`} />
      </td>
      <td className={`${td} whitespace-nowrap font-bold`}>
        <InlineEditable value={course.name} onSave={(name) => save({ name })} label="授業名" maxChars={MAX_COURSE_NAME} />
      </td>
      {countCell("first")}
      {countCell("second")}
      <td className={td}>
        <button
          type="button"
          onClick={() => setEditingTitles(true)}
          className="whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-sm transition-[transform,border-color] hover:border-[var(--accent)] active:scale-95"
        >
          タイトルを入れる
        </button>
        {editingTitles && (
          <SessionTitlesEditor
            course={course}
            onClose={() => setEditingTitles(false)}
            onSave={(curriculum, curriculumSecond) => save({ curriculum, curriculumSecond })}
          />
        )}
      </td>
      <td className={`${td} text-sm text-[var(--muted)]`}>{done || "まだありません"}</td>
    </tr>
  );
}

/**
 * 回ごとのタイトルを前もって入れる画面。前期・後期を切り替え、第1回から回数分の欄を並べる。
 * タイトルは作成画面で回を選んだときにスライドのタイトルへ入る
 */
function SessionTitlesEditor({
  course,
  onClose,
  onSave,
}: {
  course: Course;
  onClose: () => void;
  onSave: (curriculum: SessionPlan[], curriculumSecond: SessionPlan[]) => Promise<boolean>;
}) {
  const [term, setTerm] = useState<Term>("first");
  // 期ごとのタイトルの一覧（回数分の欄。回数より多くタイトルが入っていればその分も出す）
  const [titles, setTitles] = useState<Record<Term, string[]>>(() => {
    const of = (t: Term) => Array.from({ length: termSessions(course, t) }, (_, i) => termPlans(course, t)[i]?.theme ?? "");
    return { first: of("first"), second: of("second") };
  });
  const [saving, setSaving] = useState(false);

  // タイトルだけを差し替える（回ごとの内容・扱わない内容は今のまま残す）
  const toPlans = (t: Term) =>
    titles[t].map((theme, i) => {
      const old = termPlans(course, t)[i];
      return { theme: theme.trim(), topics: old?.topics ?? [], excludes: old?.excludes ?? [] };
    });

  async function handleSave() {
    setSaving(true);
    const ok = await onSave(toPlans("first"), toPlans("second"));
    setSaving(false);
    if (ok) {
      toast.success("回のタイトルを保存しました");
      onClose();
    }
  }

  return (
    <Modal onClose={onClose} title={`「${course.name}」の回のタイトル`}>
      <div className="flex flex-col gap-5 rounded-lg bg-[var(--surface)] p-6 shadow-lg">
        <h2 className="text-lg font-bold">「{course.name}」の回のタイトル</h2>
        {/* 前期・後期の切り替え（内容幅で止める） */}
        <div className="flex w-fit gap-1 rounded-md bg-[var(--background)] p-1">
          {TERMS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTerm(t.key)}
              className={`min-w-20 flex-1 rounded px-4 py-1.5 text-sm font-bold outline-none transition-[transform,background-color] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30 active:scale-95 ${
                t.key === term ? "bg-[var(--accent)] text-[var(--accent-foreground)]" : "text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {titles[term].length === 0 ? (
          <p className="text-sm text-[var(--muted)]">表の「{termLabel(term)}」に回数を入れると、ここに回ごとの欄が出ます。</p>
        ) : (
          <ol className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto pr-1 [scrollbar-gutter:stable]">
            {titles[term].map((value, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="w-14 shrink-0 text-right text-sm tabular-nums text-[var(--muted)]">第{i + 1}回</span>
                <input
                  className="w-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-base outline-none md:text-sm transition-[border-color,box-shadow] hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                  value={value}
                  maxLength={80}
                  placeholder="タイトル（任意）"
                  onChange={(e) => setTitles((all) => ({ ...all, [term]: all[term].map((x, j) => (j === i ? e.target.value : x)) }))}
                />
              </li>
            ))}
          </ol>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md border border-[var(--border-strong)] px-4 py-2 text-sm transition-transform active:scale-95">
            キャンセル
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
          >
            {saving ? "保存中" : "保存"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * 授業を足すときの、表の一番下の新しい行。名前を直すときと同じく、入力欄の箱を出さずにその場で打つ（InlineEditable）。
 * Enter かほかの所を押すと追加、Esc で取り消し。何も入れなければ何も足さずに閉じる
 */
function NewCourseRow({ clientId, onDone }: { clientId: string; onDone: () => void }) {
  const [, startTransition] = useTransition();

  function save(next: string) {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await saveCourseAction({
          clientId,
          name: next,
          language: "",
          firstSessions: null,
          secondSessions: null,
          minutes: null,
          templateId: null,
          curriculum: [],
          curriculumSecond: [],
        });
        if (res.error) toast.error(res.error);
        onDone();
        resolve(!res.error);
      }),
    );
  }

  return (
    <tr className="border-t border-[var(--border)]">
      <td />
      <td className={`${td} whitespace-nowrap font-bold`}>
        <InlineEditable value="" startEditing onSave={save} onEnd={onDone} label="新しい授業の名前" placeholder="授業名" />
      </td>
      <td colSpan={4} />
    </tr>
  );
}

/**
 * クライアントを足すときの、表の一番下の新しい行（授業を足すときの NewCourseRow と同じ形）。
 * Enter かほかの所を押すと追加、Esc で取り消し。何も入れなければ何も足さずに閉じる
 */
function NewClientRow({ onDone }: { onDone: () => void }) {
  const [, startTransition] = useTransition();

  function save(next: string) {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await saveClientAction(next);
        if (res.error) toast.error(res.error);
        onDone();
        resolve(!res.error);
      }),
    );
  }

  return (
    <tr className="border-t border-[var(--border)]">
      <td />
      <td className={`${td} font-bold`}>
        <InlineEditable value="" startEditing onSave={save} onEnd={onDone} label="新しいクライアントの名前" placeholder="クライアント名" maxChars={MAX_NAME} />
      </td>
      <td colSpan={3} />
    </tr>
  );
}

// クライアントの追加・名前の変更。削除は名前の変更を開いた中にだけ出す
function ClientEditor({ client, onClose }: { client?: Client; onClose: () => void }) {
  const [name, setName] = useState(client?.name ?? "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function save() {
    setError("");
    startTransition(async () => {
      const res = await saveClientAction(name, client?.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  function remove() {
    if (!client) return;
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteClientAction(client.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  return (
    <section className="flex max-w-xl flex-col gap-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-5">
      <h2 className="font-bold text-[var(--accent)]">{client ? "クライアントを編集" : "クライアントを追加"}</h2>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">クライアント名</span>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} placeholder="例: 〇〇株式会社" autoFocus />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {client && (
          <button type="button" className={`mr-auto ${dangerButton}`} disabled={isPending} onClick={() => setConfirming(true)}>
            削除
          </button>
        )}
        <button type="button" className={plainButton} onClick={onClose}>
          キャンセル
        </button>
        <button type="button" className={primaryButton} disabled={isPending || !name.trim()} onClick={save}>
          {client ? "更新" : "追加"}
        </button>
      </div>
      {confirming && client && (
        <ConfirmDialog
          message={`クライアント「${client.name}」と、その授業${client.courses.length}件を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}

