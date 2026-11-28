"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { InlineEditable } from "@/components/InlineEditable";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { ClientIcon } from "@/components/TabIcons";
import {
  deleteCourseAction,
  deleteClientAction,
  saveCourseAction,
  saveClientAction,
} from "@/app/courses/actions";
import type { Course, Client } from "@/lib/slides/courses";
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

const th = "px-4 py-3 text-left text-sm font-medium text-[var(--muted)]";
const td = "px-4 py-3 text-base break-words";

/**
 * クライアントと授業の管理。クライアントごとに見出しを立て、その下に請け負っている授業を表で出す
 * （履歴・編集タブと同じ表の見た目）。授業は名前と全回数だけを持ち、回ごとに資料を作る。
 * 足す・直すときは入力欄を開く。削除は入力欄の中にだけ出す（共通ルール）
 */
export function CourseManager({ clients, title }: { clients: Client[]; title: string }) {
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

      {clients.length === 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-[var(--muted)]">クライアント</h2>
          <CourseTable courses={[]} empty="クライアントはありません" addClient={() => setPanel({ kind: "client" })} />
        </section>
      )}
      {clients.map((s) => (
        <section key={s.id} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ClientHeading client={s} />
          </div>
          <CourseTable
            courses={s.courses}
            empty="授業はありません"
            adding={addingFor === s.id ? { clientId: s.id, done: () => setAddingFor(null) } : undefined}
          />
          {/* 授業の追加は表の下に、表と同じ幅で置く（押すと表の一番下に入力の行が出る） */}
          <button
            type="button"
            disabled={addingFor === s.id}
            onClick={() => setAddingFor(s.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--border-strong)] py-3 text-sm text-[var(--muted)] transition-[transform,background-color,border-color,color] duration-150 hover:border-[var(--accent)] hover:bg-[var(--accent)]/5 hover:text-[var(--accent)] active:scale-[0.99] disabled:opacity-40"
          >
            ＋ 授業を追加
          </button>
        </section>
      ))}
    </div>
  );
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
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-card)]">
      <table className="w-full table-fixed border-collapse">
        <thead className="[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-[var(--surface)]">
          <tr className="border-b border-[var(--border)]">
            <th className={th}>授業名</th>
            <th className={`${th} w-36 text-right`}>全回数</th>
            <th className={`${th} w-[30%]`}>作成済み</th>
          </tr>
        </thead>
        <tbody>
          {courses.length === 0 && !adding && (
            <tr>
              <td colSpan={3}>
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
            <CourseRow key={c.id} course={c} />
          ))}
          {adding && <NewCourseRow clientId={adding.clientId} onDone={adding.done} />}
        </tbody>
      </table>
    </div>
  );
}

// Enter で確定する（日本語の変換を確定する Enter では確定しない）。Esc で取り消す
function enterOrEsc(e: React.KeyboardEvent, onEnter: () => void, onEsc: () => void) {
  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
    e.preventDefault();
    onEnter();
  } else if (e.key === "Escape") {
    onEsc();
  }
}

/**
 * クライアント名の見出し。右の鉛筆ボタンで、見た目を変えずにその場で名前を直せる（InlineEditable）。
 * 削除は名前を直している間だけ横に出す（取り消せない操作は編集の奥に置く）
 */
function ClientHeading({ client }: { client: Client }) {
  const [confirming, setConfirming] = useState(false);
  const [, startTransition] = useTransition();

  function save(next: string) {
    return new Promise<boolean>((resolve) =>
      startTransition(async () => {
        const res = await saveClientAction(next, client.id);
        if (res.error) toast.error(res.error);
        else toast.success("クライアント名を変えました");
        resolve(!res.error);
      }),
    );
  }

  function remove() {
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteClientAction(client.id);
      if (res.error) toast.error(res.error);
      else toast.success(`クライアント「${client.name}」を削除しました`);
    });
  }

  return (
    <h2 className="mr-auto text-lg font-bold text-[var(--accent)]">
      <InlineEditable
        value={client.name}
        onSave={save}
        label="クライアント名"
        whileEditing={<DeleteWhileEditing onClick={() => setConfirming(true)} />}
      />
      {confirming && (
        <ConfirmDialog
          message={`クライアント「${client.name}」と、その授業${client.courses.length}件を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
          onConfirm={remove}
          onCancel={() => setConfirming(false)}
        />
      )}
    </h2>
  );
}

// 直している間だけ出す削除のボタン。押しても文字の欄から離れたことにしない（離れると直すのが取り消されて消えるため）
function DeleteWhileEditing({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label="削除"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-red-300 text-red-600 transition-[transform,background-color] duration-150 hover:bg-red-50 active:scale-90"
    >
      <Trash2 size={14} aria-hidden />
    </button>
  );
}

/**
 * 授業の1行。授業名と全回数は、右の鉛筆ボタンで見た目を変えずにその場で直せる。
 * 授業の削除は、授業名を直している間だけ横に出す
 */
function CourseRow({ course }: { course: Course }) {
  const [confirming, setConfirming] = useState(false);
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
        else toast.success("保存しました");
        resolve(!res.error);
      }),
    );
  }

  function remove() {
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteCourseAction(course.id);
      if (res.error) toast.error(res.error);
      else toast.success(`授業「${course.name}」を削除しました`);
    });
  }

  return (
    <tr className="border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60">
      <td className={`${td} font-medium`}>
        <InlineEditable
          value={course.name}
          onSave={(name) => save({ name })}
          label="授業名"
          whileEditing={<DeleteWhileEditing onClick={() => setConfirming(true)} />}
        />
        {confirming && (
          <ConfirmDialog
            message={`授業「${course.name}」を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
            onConfirm={remove}
            onCancel={() => setConfirming(false)}
          />
        )}
      </td>
      <td className={`${td} text-right tabular-nums whitespace-nowrap`}>
        <span className="inline-flex justify-end">
          <InlineEditable
            value={course.totalSessions ? String(course.totalSessions) : ""}
            display={course.totalSessions ? `${course.totalSessions}回` : "—"}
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
 * 授業を足すときの、表の一番下の入力の行。授業名を入れて Enter で追加する。
 * 何も入れずに Enter を押すか、Esc を押すか、空のまま欄の外を押したら、何も足さずに閉じる
 */
function NewCourseRow({ clientId, onDone }: { clientId: string; onDone: () => void }) {
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();

  function confirm() {
    const next = name.trim();
    if (!next) return onDone();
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
      else {
        toast.success(`授業「${next}」を足しました`);
        onDone();
      }
    });
  }

  return (
    <tr className="animate-in fade-in border-t border-[var(--border)] bg-[var(--accent)]/5 duration-150">
      <td className={td}>
        <input
          autoFocus
          value={name}
          disabled={isPending}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => enterOrEsc(e, confirm, onDone)}
          onBlur={() => !name.trim() && onDone()}
          placeholder="授業名を入れて Enter"
          aria-label="新しい授業の名前"
          className={inputClass}
        />
      </td>
      <td colSpan={3} className={`${td} text-sm text-[var(--muted)]`}>
        Enter で追加・Esc で取り消し
      </td>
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
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="例: 〇〇株式会社" autoFocus />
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

