"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { downloadPptx, SAMPLE_DECK } from "@/lib/slides/download";
import {
  countContentSlides,
  type Deck,
  type Outline,
} from "@/lib/slides/types";
import type { Layout } from "@/lib/slides/layout";
import { MAX_TEMPLATE_NAME, type Template } from "@/lib/slides/templates";
import { DEV_TEMPLATE, isDevTrigger } from "@/lib/slides/devTemplate";
import { saveTemplateAction } from "@/app/templates/actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Modal";
import type { School } from "@/lib/slides/courses";
import { toast } from "sonner";
import { motion } from "motion/react";

// 選ぶボタン（学校法人・授業・回）。選んでいるものは塗りつぶす
const chipClass = (active: boolean) =>
  `rounded-lg border px-4 py-1.5 text-sm transition-transform active:scale-95 ${
    active ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]" : "border-[var(--border)] hover:border-[var(--accent)]"
  }`;

const inputClass =
  "w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";

// 進み具合の表示（サーバーから流れてくる段階）
const STAGE_LABELS = {
  research: "1/3 Webで調べています。",
  compose: "2/3 置き方を選んで本文を作っています。",
  save: "3/3 履歴に保存しています。",
} as const;

// ドラッグ中の状態。scope は並べ替える範囲（"sec" か "sub<中項目の番号>"）、from/over は元と今の位置
type Drag = { scope: string; id: number; from: number; over: number; dy: number; shift: number };
type TextInput = { id: number; text: string };
// 中項目1つ分の入力欄。subs は小項目（任意）
type SectionInput = TextInput & { subs: TextInput[] };

/**
 * タイトルと中項目（任意で小項目）を入れてリサーチを始めるフォーム。終わったらポップアップを出し、編集タブのその資料へ移る。
 * 中項目・小項目はテンプレートから埋めたり、今の内容をテンプレートとして保存したりできる
 */
export function DeckForm({ templates, schools, layout }: { templates: Template[]; schools: School[]; layout: Layout }) {
  // どの授業の第何回として作るか（任意）。選ぶとタイトルと構成をその回の内容で埋める
  const [schoolId, setSchoolId] = useState(schools.length === 1 ? schools[0].id : "");
  const [courseId, setCourseId] = useState("");
  const [sessionNo, setSessionNo] = useState<number | null>(null);
  const school = schools.find((s) => s.id === schoolId);
  const course = school?.courses.find((c) => c.id === courseId);
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [target, setTarget] = useState("");
  const [urlInputs, setUrlInputs] = useState<TextInput[]>([{ id: 1000, text: "" }]);
    const [proposing, setProposing] = useState(false);
  const [proposal, setProposal] = useState<{ sections: Outline[]; comment: string } | null>(null);
  const [proposalError, setProposalError] = useState("");
  const [sectionInputs, setSectionInputs] = useState<SectionInput[]>([
    { id: 0, text: "", subs: [] },
  ]);
  const nextId = useRef(1001); // 入力欄ごとの識別番号
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [stage, setStage] = useState<"research" | "compose" | "save">("research");
  const [error, setError] = useState("");
  const [closed, setClosed] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true }); // 畳んだ枠（番号 → 畳んでいるか）。最初は題材だけ開く
  // ここまで進んだ枠の番号。これより先の枠は、まだ入力していない枠として薄く出す（最初は 1 の題材だけはっきり）
  const [reached, setReached] = useState(0);
  const [doneId, setDoneId] = useState<string | null>(null); // 作り終えて履歴に入った資料（ポップアップを出す）

  // テンプレート
  const [templateId, setTemplateId] = useState("");
  const [saving, setSaving] = useState(false); // 保存欄を開いているか
  const [templateName, setTemplateName] = useState("");
  const [confirmingOverwrite, setConfirmingOverwrite] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [isSavingTemplate, startSaveTemplate] = useTransition();

  // リサーチ中の経過秒数を表示する
  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [loading]);

  // 空欄を除いた中項目・小項目。空欄の中項目の下の小項目も除く
  const sections: Outline[] = sectionInputs
    .map((s) => ({
      heading: s.text.trim(),
      subheadings: s.subs.map((sub) => sub.text.trim()).filter(Boolean),
    }))
    .filter((o) => o.heading !== "");
  const slideCount = countContentSlides(sections);
  const urls = urlInputs.map((u) => u.text.trim()).filter(Boolean);
  const badUrl = urls.find((u) => !/^https?:\/\/\S+$/.test(u));
  // 作成ボタンが押せない理由（押せるときは null）
  const blockReason =
    title.trim() === "" ? "タイトルを入れてください" : badUrl ? "URLの形を直してください" : sections.length === 0 ? "構成に中項目を1つ以上入れてください" : null;
  const canSubmit = title.trim() !== "" && sections.length > 0 && !badUrl && !loading;

  // 構成の提案をもらう。指定した構成があれば残したまま、足したほうがよい項目を提案してもらう
  async function handlePropose() {
    setProposing(true);
    setProposal(null);
    setProposalError("");
    try {
      const res = await fetch("/api/outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, target, urls, sections, ...(course && sessionNo ? { courseId: course.id, sessionNo } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "提案に失敗しました。");
      setProposal(data);
    } catch (e) {
      setProposalError(e instanceof Error ? e.message : String(e));
    } finally {
      setProposing(false);
    }
  }

  function adoptProposal() {
    if (!proposal) return;
    setSectionInputs(
      proposal.sections.map((o) => ({
        id: nextId.current++,
        text: o.heading,
        subs: o.subheadings.map((text) => ({ id: nextId.current++, text })),
      })),
    );
    setProposal(null);
  }

  // ドラッグで並べ替える。つかんだ項目はカーソルに合わせて動き、ほかの項目は上下に避ける。
  // 離した位置で順番を確定する（マウスも指も pointer イベントで同じ扱い）
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragInfo = useRef<{ rects: { id: number; top: number; height: number }[]; startY: number } | null>(null);
  const latestDrag = useRef<Drag | null>(null);
  latestDrag.current = drag;

  function startDrag(e: React.PointerEvent, scope: string, id: number) {
    e.preventDefault();
    const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-drag-scope="${scope}"]`));
    const rects = els.map((el) => {
      const r = el.getBoundingClientRect();
      return { id: Number(el.dataset.dragId), top: r.top, height: r.height };
    });
    const from = rects.findIndex((r) => r.id === id);
    if (from < 0) return;
    const gap = rects.length > 1 ? Math.max(0, rects[1].top - (rects[0].top + rects[0].height)) : 0;
    dragInfo.current = { rects, startY: e.clientY };
    setDrag({ scope, id, from, over: from, dy: 0, shift: rects[from].height + gap });
  }

  const dragKey = drag ? `${drag.scope}:${drag.id}` : "";
  useEffect(() => {
    if (!dragKey) return;
    const move = (e: PointerEvent) => {
      const info = dragInfo.current;
      if (!info) return;
      const dy = e.clientY - info.startY;
      setDrag((d) => {
        if (!d) return d;
        const center = info.rects[d.from].top + info.rects[d.from].height / 2 + dy;
        let over = 0;
        info.rects.forEach((r, j) => {
          if (j !== d.from && r.top + r.height / 2 < center) over++;
        });
        return { ...d, dy, over };
      });
    };
    const up = () => {
      const d = latestDrag.current;
      const info = dragInfo.current;
      if (d && info && d.over !== d.from) {
        const toId = info.rects[d.over].id;
        if (d.scope === "sec") moveSection(d.id, toId);
        else moveSub(Number(d.scope.slice(3)), d.id, toId);
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragKey]);

  // ドラッグ中の見た目。つかんだ項目はカーソルに付いて動き、間を通られた項目は1つ分ずれる
  function dragStyle(scope: string, id: number, index: number): React.CSSProperties | undefined {
    if (!drag || drag.scope !== scope) return undefined;
    if (drag.id === id) {
      return {
        transform: `translateY(${drag.dy}px)`,
        position: "relative",
        zIndex: 50,
        background: "var(--background)",
        boxShadow: "0 6px 20px rgba(0,0,0,0.18)",
        borderRadius: 8,
      };
    }
    let y = 0;
    if (drag.from < drag.over && index > drag.from && index <= drag.over) y = -drag.shift;
    if (drag.from > drag.over && index >= drag.over && index < drag.from) y = drag.shift;
    return { transform: `translateY(${y}px)`, transition: "transform 150ms ease" };
  }

  function moveSection(fromId: number, toId: number) {
    if (fromId === toId) return;
    setSectionInputs((list) => {
      const from = list.findIndex((s) => s.id === fromId);
      const to = list.findIndex((s) => s.id === toId);
      if (from < 0 || to < 0) return list;
      const next = [...list];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  }

  // 小項目は同じ中項目の中でだけ動かせる
  function moveSub(sectionId: number, fromId: number, toId: number) {
    if (fromId === toId) return;
    setSectionInputs((list) =>
      list.map((s) => {
        if (s.id !== sectionId) return s;
        const from = s.subs.findIndex((x) => x.id === fromId);
        const to = s.subs.findIndex((x) => x.id === toId);
        if (from < 0 || to < 0) return s;
        const subs = [...s.subs];
        subs.splice(to, 0, subs.splice(from, 1)[0]);
        return { ...s, subs };
      }),
    );
  }

  function addSection() {
    setSectionInputs((list) => [...list, { id: nextId.current++, text: "", subs: [] }]);
  }

  function removeSection(id: number) {
    setSectionInputs((list) => list.filter((s) => s.id !== id));
  }

  function updateSection(id: number, text: string) {
    setSectionInputs((list) => list.map((s) => (s.id === id ? { ...s, text } : s)));
  }

  function addSub(sectionId: number) {
    setSectionInputs((list) =>
      list.map((s) =>
        s.id === sectionId ? { ...s, subs: [...s.subs, { id: nextId.current++, text: "" }] } : s,
      ),
    );
  }

  function removeSub(sectionId: number, subId: number) {
    setSectionInputs((list) =>
      list.map((s) =>
        s.id === sectionId ? { ...s, subs: s.subs.filter((sub) => sub.id !== subId) } : s,
      ),
    );
  }

  function updateSub(sectionId: number, subId: number, text: string) {
    setSectionInputs((list) =>
      list.map((s) =>
        s.id === sectionId
          ? { ...s, subs: s.subs.map((sub) => (sub.id === subId ? { ...sub, text } : sub)) }
          : s,
      ),
    );
  }

  // テンプレートを選ぶと、中項目・小項目をその内容で置き換える
  // 授業の回を選ぶ。テーマをタイトルに、構成は授業の「1回の流れ」があればそれ、無ければ扱う内容を中項目にする
  function chooseSession(no: number) {
    if (!course) return;
    setSessionNo(no);
    const plan = course.curriculum[no - 1];
    // 回のテーマがあればタイトルに入れる（無ければ入力済みのタイトルを残す）
    if (plan?.theme) setTitle(plan.theme);
    if (course.templateId && templates.some((t) => t.id === course.templateId)) {
      applyTemplate(course.templateId);
    } else if (plan && plan.topics.length > 0) {
      setTemplateId("");
      setSectionInputs(plan.topics.map((text) => ({ id: nextId.current++, text, subs: [] })));
    }
  }

  function applyTemplate(id: string) {
    setTemplateId(id);
    const template = templates.find((t) => t.id === id);
    if (!template || template.sections.length === 0) return;
    setSectionInputs(
      template.sections.map((o) => ({
        id: nextId.current++,
        text: o.heading,
        subs: o.subheadings.map((text) => ({ id: nextId.current++, text })),
      })),
    );
  }

  // 開発用: タイトルが「dev」で Enter を押すと、題材・ターゲット・構成を一度に入れ、全部の枠を開く
  function applyDevTemplate() {
    setReached(3); // 全部の項目を埋めるので、全部の枠をはっきり出す
    setTitle(DEV_TEMPLATE.title);
    setSubtitle(DEV_TEMPLATE.subtitle);
    setTarget(DEV_TEMPLATE.target);
    setUrlInputs(DEV_TEMPLATE.urls.length > 0 ? DEV_TEMPLATE.urls.map((text) => ({ id: nextId.current++, text })) : [{ id: nextId.current++, text: "" }]);
    setSectionInputs(
      DEV_TEMPLATE.sections.map((o) => ({
        id: nextId.current++,
        text: o.heading,
        subs: o.subheadings.map((text) => ({ id: nextId.current++, text })),
      })),
    );
    setProposal(null);
  }

  function openSaveTemplate() {
    // 選んだテンプレートがあればその名前を入れておく（そのまま保存すると上書き）
    setTemplateName(templates.find((t) => t.id === templateId)?.name ?? "");
    setTemplateError("");
    setSaving(true);
  }

  function requestSaveTemplate() {
    const name = templateName.trim();
    if (templates.some((t) => t.name === name)) {
      setConfirmingOverwrite(true);
      return;
    }
    saveTemplate();
  }

  function saveTemplate() {
    setConfirmingOverwrite(false);
    setTemplateError("");
    startSaveTemplate(async () => {
      const result = await saveTemplateAction(templateName, sections);
      if (result.error) {
        setTemplateError(result.error);
        return;
      }
      setSaving(false);
      toast.success(`テンプレート「${templateName.trim()}」を保存しました`);
    });
  }

  async function handleResearch() {
    setElapsed(0);
    setStage("research");
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, subtitle, target, urls, sections }),
      });
      // 入力の誤りやログイン切れは、ふつうの JSON で返ってくる
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "リサーチに失敗しました。");
      }
      // 進み具合が1行ずつ流れてくる。最後の行が結果（done）かエラー
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished: { deck: Deck; id: string | null; saveError?: string } | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (value) buffer += value;
        const lines = buffer.split("\n");
        buffer = done ? "" : lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const message = JSON.parse(line);
          if (message.stage) setStage(message.stage);
          if (message.error) throw new Error(message.error);
          if (message.done) finished = message.done;
        }
        if (done) break;
      }
      if (!finished) throw new Error("リサーチの途中で通信が切れました。もう一度試してください。");
      if (!finished.id) {
        // 履歴に保存できなかったときは、せめてその場でダウンロードできるようにする
        await downloadPptx(finished.deck, layout);
        throw new Error(`${finished.saveError} スライドはダウンロードしました。`);
      }
      setDoneId(finished.id);
      setLoading(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  }

  async function handleSample() {
    setError("");
    try {
      // 入力済みのタイトル・サブタイトルがあれば表紙のサンプル文に使う（空欄はダミーの文のまま）
      await downloadPptx({
        ...SAMPLE_DECK,
        title: title.trim() || SAMPLE_DECK.title,
        subtitle: subtitle.trim() || SAMPLE_DECK.subtitle,
      }, layout);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const STEPS = ["題材", "ターゲット", "ソース", "構成"];

  // 各段階は色付きの枠にして、最初から全部を上から下へ並べる
  const done = [title.trim() !== "", target.trim() !== "", urls.length > 0 && !badUrl, sections.length > 0];
  const card = (n: number, children: React.ReactNode) => (
    <section
      key={n}
      className={`flex flex-col rounded-xl border border-[var(--accent)]/30 bg-[var(--surface)] p-4 transition-opacity duration-300 md:p-6 ${n > reached ? "opacity-50" : "opacity-100"}`}
    >
      {/* 見出しを押すと枠を畳む・開く（入力を終えた枠を閉じて縦の長さを減らすため） */}
      <button
        type="button"
        onClick={() => {
          setClosed((c) => ({ ...c, [n]: !c[n] }));
          // 見出しから先の枠を開いたときも、そこまで進んだものとしてはっきりさせる
          setReached((r) => Math.max(r, n));
        }}
        aria-expanded={!closed[n]}
        className="-m-2 flex items-center gap-3 rounded-lg p-2 text-left text-base font-bold text-[var(--accent)] transition-colors duration-200 hover:bg-[var(--accent)]/10 active:bg-[var(--accent)]/15"
      >
        {/* 入力を終えた枠は番号をチェックの印にする */}
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm text-[var(--accent-foreground)]">{done[n] ? "✓" : n + 1}</span>
        <span className="flex-1">{STEPS[n]}</span>
        <span aria-hidden className={`text-sm transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${closed[n] ? "-rotate-90" : ""}`}>▼</span>
      </button>
      {/* 畳む・開くは motion で高さ（auto まで）を動かす。速く動き出して、だんだん遅くなりながら止まる。
          開くときは中身が少し下から浮き上がる。閉じても中身は残す（入力中の内容を保つため） */}
      <motion.div
        initial={false}
        animate={closed[n] ? { height: 0, opacity: 0 } : { height: "auto", opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="overflow-hidden"
        inert={closed[n]}
      >
        <motion.div
          initial={false}
          animate={{ y: closed[n] ? 12 : 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-5 pt-5"
        >
          {children}
          {/* 「次へ」で今の枠を閉じ、次の枠を開く */}
          {n < 3 && (
            <button
              type="button"
              onClick={() => {
                setClosed((c) => ({ ...c, [n]: true, [n + 1]: false }));
                setReached((r) => Math.max(r, n + 1));
              }}
              disabled={(n === 0 && !done[0]) || (n === 2 && !!badUrl)}
              className="w-fit rounded-lg bg-[var(--accent)] px-6 py-2 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
            >
              次へ
            </button>
          )}
        </motion.div>
      </motion.div>
    </section>
  );

  return (
    <div className="flex flex-col gap-5">

      {/* 外側の枠。中に段階ごとの枠を並べる */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 p-3 md:p-5">
      {card(0, <>
      {schools.length > 0 && (
        // 授業の第何回として作るか。学校法人 → 授業 → 回の順に選ぶ（選ばなくても作れる）
        <div className="flex flex-col gap-3 text-sm">
          <span className="font-medium">
            授業
            <span className="ml-2 rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-xs text-[var(--muted)]">任意</span>
          </span>
          <div className="flex flex-wrap gap-2">
            {schools.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSchoolId(s.id === schoolId ? "" : s.id);
                  setCourseId("");
                  setSessionNo(null);
                }}
                className={chipClass(s.id === schoolId)}
              >
                {s.name}
              </button>
            ))}
          </div>
          {school && (
            <div className="flex flex-wrap gap-2">
              {school.courses.length === 0 && <span className="text-[var(--muted)]">授業タブで授業を足してください</span>}
              {school.courses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCourseId(c.id === courseId ? "" : c.id);
                    setSessionNo(null);
                  }}
                  className={chipClass(c.id === courseId)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
          {course && (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: Math.max(course.totalSessions ?? 0, course.curriculum.length, 1) }, (_, i) => i + 1).map((no) => (
                <button
                  key={no}
                  type="button"
                  onClick={() => chooseSession(no)}
                  title={course.curriculum[no - 1]?.theme}
                  className={chipClass(no === sessionNo)}
                >
                  {/* 作成済みの回には ✓ を付ける */}
                  第{no}回{course.doneSessions.includes(no) ? " ✓" : ""}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">
          1枚目のスライドタイトル
          <span className="ml-2 rounded-full bg-[var(--danger)] px-2 py-0.5 text-xs text-white">
            必須
          </span>
        </span>
        <input
          className={inputClass}
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            // 日本語入力の変換確定の Enter では動かさない
            if (e.key === "Enter" && !e.nativeEvent.isComposing && isDevTrigger(title)) {
              e.preventDefault();
              applyDevTemplate();
            }
          }}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">サブタイトル <span className="ml-2 rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-xs text-[var(--muted)]">任意</span></span>
        <input
          className={inputClass}
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
        />
      </label>

      </>)}

      {card(1, (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">ターゲット <span className="ml-2 rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-xs text-[var(--muted)]">任意</span></span>
          <input
            className={inputClass}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="例: プログラミング初心者の大学1年生"
          />
        </label>
      ))}

      {card(2, (
        <div className="flex flex-col gap-2 text-sm">
          <span className="font-medium">ソースのURL <span className="ml-2 rounded-full border border-[var(--border-strong)] px-2 py-0.5 text-xs text-[var(--muted)]">任意</span></span>
          {urlInputs.map((u) => (
            <div key={u.id} className="flex items-center gap-2">
              <input
                className={inputClass}
                value={u.text}
                onChange={(e) =>
                  setUrlInputs((list) => list.map((x) => (x.id === u.id ? { ...x, text: e.target.value } : x)))
                }
                placeholder="https://"
                inputMode="url"
              />
              <button
                type="button"
                className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs transition-transform active:scale-95 disabled:opacity-30"
                onClick={() => setUrlInputs((list) => list.filter((x) => x.id !== u.id))}
                disabled={urlInputs.length === 1}
                aria-label="このURLを取り除く"
              >
                ×
              </button>
            </div>
          ))}
          {urlInputs.length < 5 && (
            <button
              type="button"
              className="w-fit rounded-lg border border-[var(--border)] px-4 py-2 text-sm transition-transform hover:border-[var(--accent)] active:scale-[0.98]"
              onClick={() => setUrlInputs((list) => [...list, { id: nextId.current++, text: "" }])}
            >
              ＋ URLを追加
            </button>
          )}
          {badUrl && <p className="text-sm text-red-600">「{badUrl}」は http:// か https:// で始まるURLにしてください。</p>}
        </div>
      ))}

      {card(3, <>
      <div className="flex flex-col gap-2 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium">構成</span>
          <button
            type="button"
            className="w-fit rounded-lg border border-[var(--accent)] px-5 py-2 text-sm text-[var(--accent)] transition-transform active:scale-95 disabled:opacity-50"
            onClick={handlePropose}
            disabled={proposing || loading}
          >
            {proposing ? "提案を考えています…" : sections.length > 0 ? "構成の提案をもらう" : "構成を提案してもらう"}
          </button>
        </div>
        {templates.length > 0 && (
          // テンプレートは名前のボタンから選ぶ。押すと中項目・小項目がその内容に置き換わる
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applyTemplate(t.id)}
                className={`rounded-lg border px-4 py-1.5 text-sm transition-transform active:scale-95 ${
                  templateId === t.id
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "border-[var(--border)] hover:border-[var(--accent)]"
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}
        {sectionInputs.map((s, i) => (
          <div
            key={s.id}
            data-drag-scope="sec"
            data-drag-id={s.id}
            style={dragStyle("sec", s.id, i)}
            className="flex flex-col gap-2"
          >
            <div className="flex items-center gap-2">
              {/* つかむ部分。ここをドラッグすると中項目ごと並べ替わる */}
              <span
                onPointerDown={(e) => startDrag(e, "sec", s.id)}
                className="shrink-0 cursor-grab touch-none select-none px-1 text-lg leading-none text-[var(--muted)] active:cursor-grabbing"
                aria-label={`中項目${i + 1}をドラッグして並べ替え`}
              >
                ⠿
              </span>
              <span className="w-6 shrink-0 text-right text-[var(--muted)]">{i + 1}.</span>
              {/* 取り除く「×」は入力欄の枠の中（右端）に置く */}
              <div className="relative flex-1">
                <input
                  className={`${inputClass} pr-10`}
                  value={s.text}
                  onChange={(e) => updateSection(s.id, e.target.value)}
                  placeholder="中項目を入力"
                />
                <button
                  type="button"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md px-2 py-0.5 text-base leading-none text-[var(--muted)] transition-colors hover:text-[var(--foreground)] active:scale-95 disabled:opacity-30"
                  onClick={() => removeSection(s.id)}
                  disabled={sectionInputs.length === 1}
                  aria-label={`中項目${i + 1}を取り除く`}
                >
                  ×
                </button>
              </div>
            </div>
            {s.subs.map((sub, j) => (
              <div
                key={sub.id}
                data-drag-scope={`sub${s.id}`}
                data-drag-id={sub.id}
                style={dragStyle(`sub${s.id}`, sub.id, j)}
                className="ml-8 flex items-center gap-2"
              >
                <span
                  onPointerDown={(e) => startDrag(e, `sub${s.id}`, sub.id)}
                  className="w-6 shrink-0 cursor-grab touch-none select-none text-center text-lg leading-none text-[var(--muted)] active:cursor-grabbing"
                  aria-label={`小項目${i + 1}-${j + 1}をドラッグして並べ替え`}
                >
                  ⠿
                </span>
                <span className="w-8 shrink-0 text-right text-xs text-[var(--muted)]">
                  {i + 1}-{j + 1}
                </span>
                <div className="relative flex-1">
                  <input
                    className={`${inputClass} pr-10`}
                    value={sub.text}
                    onChange={(e) => updateSub(s.id, sub.id, e.target.value)}
                    placeholder="小項目を入力"
                  />
                  <button
                    type="button"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md px-2 py-0.5 text-base leading-none text-[var(--muted)] transition-colors hover:text-[var(--foreground)] active:scale-95"
                    onClick={() => removeSub(s.id, sub.id)}
                    aria-label={`小項目${i + 1}-${j + 1}を取り除く`}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
            {/* 小項目の入力欄と左右の端をそろえる（つかむ部分・番号と同じ幅の空きを左に置く） */}
            <div className="ml-8 flex items-center gap-2">
              <span className="w-6 shrink-0" />
              <span className="w-8 shrink-0" />
              <button
                type="button"
                className="h-10 flex-1 rounded-md border border-[var(--border)] text-base leading-none transition-[transform,background-color,border-color] hover:border-[var(--accent)] hover:bg-[var(--accent)]/10 hover:text-[var(--accent)] active:scale-[0.98]"
                onClick={() => addSub(s.id)}
              >
                ＋小項目を追加
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          className="ml-8 rounded-lg border border-[var(--border)] py-2 text-sm transition-transform hover:border-[var(--accent)] active:scale-[0.98]"
          onClick={addSection}
        >
          ＋ 中項目を追加
        </button>

        {saving ? (
          <div className="ml-8 flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3">
            <input
              className={inputClass}
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              maxLength={MAX_TEMPLATE_NAME}
              placeholder="テンプレート名"
              aria-label="テンプレート名"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaving(false)}
                disabled={isSavingTemplate}
                className="rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95 disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={requestSaveTemplate}
                disabled={isSavingTemplate || templateName.trim() === "" || sections.length === 0}
                className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
              >
                {isSavingTemplate ? "保存中…" : "保存"}
              </button>
            </div>
            {templateError && <p className="text-sm text-red-600">{templateError}</p>}
          </div>
        ) : (
          <button
            type="button"
            className="ml-8 w-fit rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95 disabled:opacity-30"
            onClick={openSaveTemplate}
            disabled={sections.length === 0}
          >
            中項目をテンプレートに保存
          </button>
        )}
      </div>

      {confirmingOverwrite && (
        <ConfirmDialog
          message={`テンプレート「${templateName.trim()}」はすでにあります。今の中項目で上書きしますか？`}
          confirmLabel="上書きする"
          onConfirm={saveTemplate}
          onCancel={() => setConfirmingOverwrite(false)}
        />
      )}

      <div className="flex flex-col gap-2 text-sm">
        {proposalError && <p className="text-sm text-red-600">{proposalError}</p>}
        {proposal && (
          <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3">
            <p>{proposal.comment}</p>
            <ol className="list-decimal pl-6">
              {proposal.sections.map((o, i) => {
                const isNew = !sections.some((x) => x.heading === o.heading);
                return (
                  <li key={i}>
                    {o.heading}
                    {isNew && <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 text-xs text-[var(--accent-foreground)]">追加</span>}
                    {o.subheadings.length > 0 && (
                      <ul className="list-disc pl-5 text-[var(--muted)]">
                        {o.subheadings.map((sub, j) => <li key={j}>{sub}</li>)}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setProposal(null)} className="rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95">
                使わない
              </button>
              <button type="button" onClick={adoptProposal} className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95">
                この構成にする
              </button>
            </div>
          </div>
        )}
      </div>


      </>)}
      </div>

      {/* 作成ボタンは画面の下に固定する（枠が縦に長く、ボタンが隠れるため）。スマホは下部タブバーの上 */}
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[5] -mx-2 flex flex-col gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--surface)] p-3 shadow-md md:bottom-4">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-lg bg-[var(--accent)] px-5 py-2 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
            onClick={handleResearch}
            disabled={!canSubmit}
          >
            {loading ? `リサーチ中…（${elapsed}秒）` : "リサーチしてスライド案を作る"}
          </button>
          <button
            type="button"
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm transition-transform active:scale-95"
            onClick={handleSample}
          >
            サンプル文で配置を確認
          </button>
        </div>
        {!loading && blockReason && <p className="text-sm text-[var(--danger)]">{blockReason}</p>}
        {sections.length > 0 && (
          <p className="text-sm text-[var(--muted)]">
            本文スライド {slideCount}枚
          </p>
        )}
        {loading && (
          <p className="text-sm text-[var(--muted)]">
            {STAGE_LABELS[stage]}
          </p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {doneId && (
        <Modal onClose={() => setDoneId(null)}>
          <div className="flex flex-col gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 shadow-lg">
            <p className="text-sm">スライド案ができました。履歴に保存しました。</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDoneId(null)}
                className="rounded-lg border border-[var(--border)] px-4 py-1.5 text-sm transition-transform active:scale-95"
              >
                閉じる
              </button>
              <button
                type="button"
                onClick={() => router.push(`/edit/${doneId}`)}
                className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95"
              >
                編集画面へ
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
