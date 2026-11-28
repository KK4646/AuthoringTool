"use client";

import { useState, useTransition } from "react";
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
    ) : target?.kind === "course" ? (
      <CourseEditor
        key={target.course?.id ?? `new-${target.clientId}`}
        clientId={target.clientId}
        course={target.course}
        onClose={() => setPanel(null)}
      />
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
            onEdit={(c) => setPanel({ kind: "course", clientId: s.id, course: c })}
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
          {panel?.kind === "course" && panel.clientId === s.id && panel.course && editor(panel)}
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
  addClient,
  adding,
}: {
  courses: Course[];
  empty: string;
  onEdit?: (c: Course) => void;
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
            <th className={`${th} w-24 text-right`}>全回数</th>
            <th className={`${th} w-[30%]`}>作成済み</th>
            <th className={`${th} w-24`}>操作</th>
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
            <tr key={c.id} className="border-b border-[var(--border)] transition-colors last:border-b-0 hover:bg-muted/60">
              <td className={`${td} font-medium`}>{c.name}</td>
              <td className={`${td} text-right tabular-nums`}>{c.totalSessions ? `${c.totalSessions}回` : "—"}</td>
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
 * クライアント名の見出し。ダブルクリックで、その場で名前を直せる。Enter で確定、Esc か欄の外を押すと取り消す。
 * 何も入れずに（または同じ名前のまま）Enter を押したら、変えずに終える。「編集」ボタンからも今までどおり直せる
 */
function ClientHeading({ client }: { client: Client }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(client.name);
  const [confirming, setConfirming] = useState(false);
  const [, startTransition] = useTransition();

  function remove() {
    setConfirming(false);
    startTransition(async () => {
      const res = await deleteClientAction(client.id);
      if (res.error) toast.error(res.error);
      else toast.success(`クライアント「${client.name}」を削除しました`);
    });
  }

  function cancel() {
    setName(client.name);
    setEditing(false);
  }

  function confirm() {
    const next = name.trim();
    setEditing(false);
    if (!next || next === client.name) {
      setName(client.name);
      return;
    }
    startTransition(async () => {
      const res = await saveClientAction(next, client.id);
      if (res.error) {
        toast.error(res.error);
        setName(client.name);
      } else toast.success("クライアント名を変えました");
    });
  }

  if (editing || confirming) {
    return (
      <div className="mr-auto flex w-full max-w-lg items-center gap-3">
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => enterOrEsc(e, confirm, cancel)}
          onBlur={() => !confirming && cancel()}
          aria-label="クライアント名"
          className={`${inputClass} text-lg font-bold`}
        />
        {/* 削除は名前を直している間だけ出す（取り消せない操作は編集の奥に置く）。押しても入力欄から離れたことにしない */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setConfirming(true)}
          className={`shrink-0 ${dangerButton}`}
        >
          削除
        </button>
        {confirming && (
          <ConfirmDialog
            message={`クライアント「${client.name}」と、その授業${client.courses.length}件を削除しますか？作った資料は履歴に残ります。元に戻せません。`}
            onConfirm={remove}
            onCancel={() => {
              setConfirming(false);
              cancel();
            }}
          />
        )}
      </div>
    );
  }
  return (
    <h2
      onDoubleClick={() => setEditing(true)}
      title="ダブルクリックで名前を変える"
      className="mr-auto cursor-text rounded-md px-1 text-lg font-bold text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/8"
    >
      {name}
    </h2>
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

const toNumber = (text: string) => {
  const n = Number(text.trim());
  return text.trim() && Number.isInteger(n) && n > 0 ? n : null;
};

// 授業の追加・編集。持つのは授業名と全回数だけ（ほかの列は今の値をそのまま保つ）
function CourseEditor({ clientId, course, onClose }: { clientId: string; course?: Course; onClose: () => void }) {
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
        clientId,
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
