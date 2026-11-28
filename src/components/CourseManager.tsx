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
import { MAX_COURSE_NAME, MAX_NAME, type Course, type Client } from "@/lib/slides/courses";
import { buttonVariants } from "@/components/ui/button";

const inputClass =
  "w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";
// ボタンの見た目は shadcn/ui の Button と同じ（buttonVariants）
const primaryButton = buttonVariants();
const plainButton = buttonVariants({ variant: "outline" });
const dangerButton = buttonVariants({ variant: "outline", className: "border-red-600 text-red-600 hover:bg-red-50 hover:text-red-700" });

// 今開いている入力欄（クライアントの追加・名前の変更、授業の追加・編集）。一度に1つだけ開く
type Panel =
  | { kind: "client"; client?: Client }
  | { kind: "course"; clientId: string; course?: Course }
  | null;

// 見出しの行は枠・背景なしで、太い下線だけ。見出しの文字は太字で濃くして目立たせる（ユーザーの指示、2026-11-28）
const th = "px-4 py-3 text-left text-sm font-bold text-[var(--foreground)]";
// 表の見た目：見出しの下に太い下線、本体だけを枠で囲む。本体の列ごとに縦線を引く
const tableBox = "[&_tbody]:border [&_tbody]:border-[var(--border)] [&_tbody]:bg-[var(--surface)] [&_td+td]:border-l [&_td+td]:border-[var(--border)]";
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
 * 名前は鉛筆でその場で直せる。右端の「開く」で、そのクライアントの授業の表へ行く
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
            <button type="button" className={primaryButton} onClick={() => setAdding(true)}>
              ＋ クライアントを追加
            </button>
          }
        />
        {adding && <ClientEditor onClose={() => setAdding(false)} />}
      </div>
      <div ref={tableRef} className="relative">
        <SelectionBar
          count={selection.count}
          what="クライアント（とその授業）"
          onDelete={() => deleteAll(selection.ids(), deleteClientAction, selection.clear)}
        />
        <table className={`w-full table-fixed border-collapse ${tableBox}`}>
          <thead className="[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-[var(--background)]">
            <tr className="border-b-2 border-[var(--foreground)]">
              {/* 名前の列は20文字＋鉛筆が入る幅に固定し、余った幅は右端の空きの列に回す（名前と数の間を空けすぎない） */}
              <th className="w-12 px-4">
                <Checkbox checked={selection.allState} onCheckedChange={selection.toggleAll} disabled={clients.length === 0} aria-label="クライアントをすべて選ぶ" />
              </th>
              <th className={`${th} w-96`}>クライアント名</th>
              <th className={`${th} w-28 text-right`}>授業</th>
              <th className={`${th} w-32 text-right`}>作った資料</th>
              <th aria-hidden className={th} />
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 && (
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
                  <span className="text-xl font-semibold">{c.courses.reduce((n, k) => n + k.doneSessions.length, 0)}</span>
                  <span className="ml-0.5 text-sm text-[var(--muted)]">件</span>
                </td>
                <td aria-hidden />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 一覧の表のクライアント名。鉛筆でその場で直せる（失敗したときだけ知らせる）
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
      <table className={`w-full table-fixed border-collapse ${tableBox}`}>
        <thead className="[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-[var(--background)]">
          <tr className="border-b-2 border-[var(--foreground)]">
            <th className="w-12 px-4">
              <Checkbox checked={selection.allState} onCheckedChange={selection.toggleAll} disabled={courses.length === 0} aria-label="授業をすべて選ぶ" />
            </th>
            {/* 授業名は全角15文字まで1行で入る幅（鉛筆の分も含める） */}
            <th className={`${th} w-80`}>授業名</th>
            <th className={`${th} w-28 pr-[calc(1rem+2.125rem)] text-right`}>全回数</th>
            <th className={th}>作成済み</th>
          </tr>
        </thead>
        <tbody>
          {courses.length === 0 && !adding && (
            <tr>
              <td colSpan={4}>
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
 * クライアント名の見出し。右の鉛筆ボタンで、見た目を変えずにその場で名前を直せる（InlineEditable）。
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

/**
 * 授業の1行。授業名と全回数は、右の鉛筆ボタンで見た目を変えずにその場で直せる（Enter で確定、Esc で取り消し）
 */
function CourseRow({ course, selected, onToggle }: { course: Course; selected: boolean; onToggle: () => void }) {
  const [, startTransition] = useTransition();

  // 授業名・全回数のどちらかを変えて保存する（ほかの列は今の値のまま）
  function save(patch: { name?: string; totalSessions?: number | null }) {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await saveCourseAction({
          id: course.id,
          clientId: course.clientId,
          name: patch.name ?? course.name,
          language: course.language,
          totalSessions: patch.totalSessions !== undefined ? patch.totalSessions : course.totalSessions,
          minutes: course.minutes,
          templateId: course.templateId,
          curriculum: course.curriculum,
        });
        if (res.error) toast.error(res.error);
        resolve(!res.error);
      }),
    );
  }

  return (
    <tr className={`border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60 ${selected ? "bg-[var(--accent)]/5" : ""}`}>
      <td className="px-4 py-3">
        <Checkbox checked={selected} onCheckedChange={onToggle} aria-label={`「${course.name}」を選ぶ`} />
      </td>
      <td className={`${td} whitespace-nowrap font-bold`}>
        <InlineEditable value={course.name} onSave={(name) => save({ name })} label="授業名" maxChars={MAX_COURSE_NAME} />
      </td>
      <td className={`${td} text-right tabular-nums whitespace-nowrap`}>
        <span className="inline-flex justify-end">
          <InlineEditable
            value={course.totalSessions ? String(course.totalSessions) : ""}
            display={course.totalSessions ? String(course.totalSessions) : "—"}
            // 数字は大きく、「回」は小さめにして直す欄の外に付ける（直している間も「回」は残る）
            className="text-xl font-semibold"
            suffix={course.totalSessions ? <span className="-ml-1 text-sm text-[var(--muted)]">回</span> : null}
            onSave={(text) => {
              // 数字だけを読む（「20回」と書いても 20）。数字が無ければ変えずに終える
              const n = Number(text.replace(/[^0-9０-９]/g, "").replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10)));
              if (!Number.isInteger(n) || n <= 0) return false;
              return save({ totalSessions: n });
            }}
            label="全回数"
          />
        </span>
      </td>
      <td className={`${td} text-sm text-[var(--muted)]`}>
        {course.doneSessions.length === 0 ? "まだありません" : course.doneSessions.map((n) => `第${n}回`).join("・")}
      </td>
    </tr>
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
          totalSessions: null,
          minutes: null,
          templateId: null,
          curriculum: [],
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
      <td colSpan={2} />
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

