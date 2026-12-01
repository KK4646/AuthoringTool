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
import { TERMS, termLabel, termPlans, termSessions, type ClientSummary, type Course, type Term } from "@/lib/slides/courses";
import { listCoursesAction } from "@/app/clients/actions";
import { toast } from "sonner";
import { motion } from "motion/react";
import { Check, ChevronDown, ChevronRight, Loader2, Save, Sparkles } from "lucide-react";
import { OriginalDropdown } from "@/components/OriginalDropdown";
import { OutlineEditor, type SectionInput, type TextInput } from "@/components/OutlineEditor";

// 列の中の選ぶボタン（クライアント・授業・回）。選んでいるものは塗りつぶす
const rowClass = (active: boolean) =>
  `flex min-h-12 w-full items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-left text-[17px] font-bold transition-transform active:scale-[0.98] ${
    active ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]" : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"
  }`;

// 「必須・任意・ここを選ぶ」の小さな札。高さを決めて行の高さを1にし、文字が札の上下の真ん中に来るようにする
const badgeClass = "inline-flex h-6 items-center rounded-full px-2.5 align-middle text-xs font-bold leading-none";

const inputClass =
  "w-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-base font-medium outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--accent)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20";

// 進み具合の表示（サーバーから流れてくる段階）
const STAGE_LABELS = {
  research: "1/3 Webで調べています。",
  compose: "2/3 置き方を選んで本文を作っています。",
  save: "3/3 履歴に保存しています。",
} as const;


/**
 * タイトルと中項目（任意で小項目）を入れてリサーチを始めるフォーム。終わったらポップアップを出し、編集タブのその資料へ移る。
 * 中項目・小項目はテンプレートから埋めたり、今の内容をテンプレートとして保存したりできる
 */
export function DeckForm({
  templates,
  clients,
  layout,
  preloadedCourses,
}: {
  templates: Template[];
  clients: ClientSummary[];
  layout: Layout;
  /** 読み込み済みの授業（開発用の見本ページだけが渡す。ふだんはクライアントを開いたときにサーバーから読む） */
  preloadedCourses?: Record<string, Course[]>;
}) {
  // どの授業の第何回として作るか（任意）。選ぶとタイトルと構成をその回の内容で埋める
  const [clientId, setClientId] = useState(clients.length === 1 ? clients[0].id : "");
  const [courseId, setCourseId] = useState("");
  const [term, setTerm] = useState<Term | null>(null);
  const [sessionNo, setSessionNo] = useState<number | null>(null);
  // 授業はクライアントを開いたときに読む。読んだものはクライアントごとに覚えておく
  const [coursesByClient, setCoursesByClient] = useState<Record<string, Course[]>>(preloadedCourses ?? {});
  const [courseLoadError, setCourseLoadError] = useState<Record<string, boolean>>({});
  const client = clients.find((s) => s.id === clientId);
  const courses = clientId ? coursesByClient[clientId] : undefined;
  const coursesLoading = !!clientId && !courses && !courseLoadError[clientId];
  const course = courses?.find((c) => c.id === courseId);
  // 回を選んだときに自動で入れたタイトル・構成。上の階層を変えたとき、手を加えていなければ消す
  const autoFill = useRef<{ title: string | null; sections: string | null }>({ title: null, sections: null });
  const router = useRouter();
  const [title, setTitle] = useState("");
  // サブタイトルは「授業名_学校名」。授業を選ぶ前は学校名だけ（最初から学校が1つだけならその名前）
  const [subtitle, setSubtitle] = useState(clients.length === 1 ? clients[0].name : "");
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
  const [closed, setClosed] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true }); // 畳んだ枠（番号 → 畳んでいるか）。最初は授業だけ開く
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
  const isBadUrl = (u: string) => !/^https?:\/\/\S+$/.test(u);
  const badUrl = urls.find(isBadUrl);
  // URL の注意は、入力中には出さず、入力欄から離れたときにだけ出す（打ち直し始めたら消す）
  const [checkedUrlIds, setCheckedUrlIds] = useState<Set<number>>(new Set());
  const shownBadUrl = urlInputs.find((u) => checkedUrlIds.has(u.id) && u.text.trim() && isBadUrl(u.text.trim()))?.text.trim();
  // 作成ボタンが押せない理由（押せるときは null）
  const blockReason =
    title.trim() === "" ? "タイトルを入れてください" : shownBadUrl ? "URLの形を直してください" : sections.length === 0 ? "構成に中項目を1つ以上入れてください" : null;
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
        body: JSON.stringify({ title, urls, sections }),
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

  // テンプレートを選ぶと、中項目・小項目をその内容で置き換える
  // 授業の回を選ぶ。テーマをタイトルに、構成は授業の「1回の流れ」があればそれ、無ければ扱う内容を中項目にする
  // 選んだ学校・授業からサブタイトル（授業名_学校名）を作る
  const autoSubtitle = (schoolName: string, courseName = "") =>
    schoolName && courseName ? `${courseName}_${schoolName}` : schoolName;
  // サブタイトルが空か、前に自動で入れたままなら入れ替える（自分で書いたものは残す）
  function updateSubtitle(schoolName: string, courseName = "") {
    const prev = autoSubtitle(client?.name ?? "", course?.name ?? "");
    setSubtitle((cur) => (cur.trim() === "" || cur === prev ? autoSubtitle(schoolName, courseName) : cur));
  }

  // クライアントの授業を読む（読み済みなら何もしない）
  function loadCourses(id: string) {
    if (coursesByClient[id]) return;
    listCoursesAction(id)
      .then((list) => setCoursesByClient((m) => ({ ...m, [id]: list })))
      .catch(() => setCourseLoadError((e) => ({ ...e, [id]: true })));
  }

  // 最初からクライアントが1つだけで選んである場合は、その授業を読んでおく
  useEffect(() => {
    if (clientId) loadCourses(clientId);
    // 最初の1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 回を外す。その回から自動で入れたタイトル・構成は、手を加えていなければ消す（別の授業の中身が残らないように）
  function clearSession() {
    setSessionNo(null);
    const filled = autoFill.current;
    if (filled.title !== null) setTitle((cur) => (cur === filled.title ? "" : cur));
    if (filled.sections !== null && JSON.stringify(sections) === filled.sections) {
      setTemplateId("");
      setSectionInputs([{ id: nextId.current++, text: "", subs: [] }]);
    }
    autoFill.current = { title: null, sections: null };
  }

  // クライアントを選ぶ（同じものをもう一度押すと外す）。下の授業・回は必ず外す
  function selectClient(id: string) {
    const next = id === clientId ? "" : id;
    clearSession();
    setTerm(null);
    setCourseId("");
    setClientId(next);
    updateSubtitle(clients.find((x) => x.id === next)?.name ?? "");
    if (next) loadCourses(next);
  }

  // 授業を選ぶ（同じものをもう一度押すと外す）。下の回は必ず外す
  function selectCourse(c: Course) {
    const next = c.id === courseId ? "" : c.id;
    clearSession();
    setTerm(null);
    setCourseId(next);
    updateSubtitle(client?.name ?? "", next ? c.name : "");
  }

  // 前期・後期を選ぶ（同じものをもう一度押すと外す）。下の回は必ず外す
  function selectTerm(next: Term) {
    clearSession();
    setTerm(next === term ? null : next);
  }

  function chooseSession(no: number) {
    if (!course || !term) return;
    clearSession();
    if (no === sessionNo) return; // 同じ回をもう一度押すと外す
    setSessionNo(no);
    const plan = termPlans(course, term)[no - 1];
    // 回のテーマがあればタイトルに入れる（無ければ入力済みのタイトルを残す）
    if (plan?.theme) {
      setTitle(plan.theme);
      autoFill.current.title = plan.theme;
    }
    const template = course.templateId ? templates.find((t) => t.id === course.templateId) : undefined;
    if (template && template.sections.length > 0) {
      applyTemplate(template.id);
      autoFill.current.sections = JSON.stringify(template.sections.map((o) => ({ heading: o.heading, subheadings: o.subheadings })));
    } else if (plan && plan.topics.length > 0) {
      setTemplateId("");
      setSectionInputs(plan.topics.map((text) => ({ id: nextId.current++, text, subs: [] })));
      autoFill.current.sections = JSON.stringify(plan.topics.map((heading) => ({ heading, subheadings: [] })));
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

  // 開発用: タイトルが「dev」で Enter を押すと、題材・ソース・構成を一度に入れ、全部の枠を開く
  function applyDevTemplate() {
    setReached(3); // 全部の項目を埋めるので、全部の枠をはっきり出す
    setTitle(DEV_TEMPLATE.title);
    setSubtitle(DEV_TEMPLATE.subtitle);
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
        // 授業の回として作るときは、どの授業のどの期の第何回かも送る（前の回までの内容を AI に渡し、履歴を授業とつなぐ）
        body: JSON.stringify({ title, subtitle, urls, sections, ...(course && term && sessionNo ? { courseId: course.id, term, sessionNo } : {}) }),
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

  const STEPS = ["授業", "題材", "ソース", "構成"];

  // 各段階は色付きの枠にして、最初から全部を上から下へ並べる
  const done = [!!(course && term && sessionNo), title.trim() !== "", urls.length > 0 && !badUrl, sections.length > 0];
  // 選んだ内容のパス（クライアント › 授業 › 第何回）
  const pathParts = [client?.name, course?.name, term ? termLabel(term) : undefined, sessionNo ? `第${sessionNo}回` : undefined].filter((x): x is string => !!x);
  // 今どの列を選んでいるか（0: クライアント, 1: 授業, 2: 前期・後期, 3: 回, 4: 選び終えた）
  const pickerStep = !clientId ? 0 : !courseId ? 1 : !term ? 2 : !sessionNo ? 3 : 4;
  const plans = course && term ? termPlans(course, term) : [];
  // 選んだ回の前もって入れたタイトル。あればスライドのタイトルはこれで固定する
  const sessionTitle = sessionNo ? plans[sessionNo - 1]?.theme ?? "" : "";
  // 列。今選んでいる列は見出しを色付きにして「選択中」と出す
  const pickerColumn = (step: number, label: string, children: React.ReactNode, scroll = false) => (
    // 列の幅は中身（いちばん長い名前）に合わせる。空のときの案内文は幅に数えず（contain）、最低 8rem は取る
    <div className={`flex min-w-0 flex-col @min-[52rem]:min-w-32 ${step > 0 ? "border-t border-[var(--border)] @min-[52rem]:border-t-0 @min-[52rem]:border-l" : ""} ${pickerStep === step ? "bg-[var(--accent)]/5" : ""}`}>
      {/* 見出しの高さは固定する。「ここを選ぶ」の札が出る列だけ高くなると、その列のボタンが上下にずれるため */}
      <div className={`flex h-11 items-center gap-2 border-b border-[var(--border)] px-3.5 text-base font-bold ${pickerStep === step ? "text-[var(--accent)]" : "text-[var(--muted)]"}`}>
        {label}
        {pickerStep === step && <span className={`${badgeClass} bg-[var(--accent)]/15 text-[var(--accent)]`}>ここを選ぶ</span>}
      </div>
      {/* 回の列だけは項目が多くなりがちなので、列の中でスクロールする。スクロールバーの分の幅を最初から空けておき
          （scrollbar-gutter: stable）、バーが出たときに幅がガタつかないようにする。ほかの列は中身の高さまで伸ばす */}
      <div className={`flex flex-col gap-1 p-2 ${scroll ? "max-h-[22rem] overflow-y-auto [scrollbar-gutter:stable]" : ""}`}>{children}</div>
    </div>
  );
  const card = (n: number, children: React.ReactNode, summary?: string) => (
    <section
      key={n}
      // まだ進んでいない枠も、枠の背景は薄くしない（枠ごと薄くすると背景色が消えたように見えるため）。薄くするのは中の文字だけ
      className="flex flex-col rounded-xl bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] md:p-6"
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
        className={`-m-2 flex items-center gap-3 rounded-lg p-2 text-left text-xl font-bold text-[var(--accent)] transition-[color,background-color,opacity] duration-200 hover:bg-[var(--accent)]/10 active:bg-[var(--accent)]/15 ${n > reached ? "opacity-50" : "opacity-100"}`}
      >
        {/* 入力を終えた枠は番号をチェックの印にする */}
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full num-center tabular-nums bg-[var(--accent)] text-sm text-[var(--accent-foreground)]">{done[n] ? <Check size={16} strokeWidth={2.5} aria-hidden /> : n + 1}</span>
        <span className="flex min-w-0 flex-1 items-baseline gap-3">
          {STEPS[n]}
          {summary && <span className="truncate text-base font-medium text-[var(--muted)]">{summary}</span>}
        </span>
        <ChevronDown size={20} aria-hidden className={`shrink-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${closed[n] ? "-rotate-90" : ""}`} />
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
              disabled={(n === 1 && !done[1]) || (n === 2 && !!badUrl)}
              // 塗りつぶしのボタン（主ボタン）は作成ボタンだけにするので、「次へ」は枠線のボタンにする
              className="w-fit rounded-lg border border-[var(--accent)] bg-[var(--surface)] px-6 py-2 text-base font-bold text-[var(--accent)] transition-[transform,background-color] hover:bg-[var(--accent)]/8 active:scale-95 disabled:opacity-50"
            >
              次へ
            </button>
          )}
          {/* 押せない理由を、ボタンのすぐ下に出す */}
          {n === 1 && !done[1] && <p className="-mt-3 text-sm text-[var(--muted)]">タイトルを入れると次へ進めます</p>}
          {n === 2 && !!badUrl && <p className="-mt-3 text-sm text-[var(--danger-text)]">URLの形を直すと次へ進めます</p>}
        </motion.div>
      </motion.div>
    </section>
  );

  return (
    <div className="flex flex-col gap-5">

      {/* 外側の枠。中に段階ごとの枠を並べる */}
      <div className="flex flex-col gap-4 rounded-2xl bg-[var(--accent)]/10 p-3 md:p-5">
      {card(0, <>
      {clients.length > 0 && (
        // 授業の第何回として作るか。クライアント → 授業 → 回を左から右の列で選ぶ（選ばなくても作れる）
        <div className="flex flex-col gap-3 text-[17px]">
          {/* 選んだ内容をパスで見せる */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--background)] px-3 py-2">
            <span className="mr-2 text-base font-bold text-[var(--muted)]">選択中</span>
            {pathParts.length === 0 && <span className="text-[var(--muted)]">まだ選んでいません（選ばなくても作れます）</span>}
            {pathParts.map((part, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight size={14} aria-hidden className="text-[var(--muted)]" />}
                <span className={i === pathParts.length - 1 ? "font-bold" : ""}>{part}</span>
              </span>
            ))}
          </div>
          {/* 4列（学校名・授業・学期・授業回）。各列はいちばん長い名前の幅にそろえる */}
          {/* 4列を横に並べるかは、画面の幅ではなくこの枠の幅で決める（@container）。左のタブがある分、
              画面が広くても枠が狭いことがあり、文字を大きくしてから4列がはみ出していたため（ユーザーの指摘）。
              枠が 52rem 以上なら横に並べ、足りなければ縦に積む。横に並べても入りきらないときは列が縮んで名前を省略する */}
          <div className="@container">
            <div className="grid grid-cols-1 rounded-lg border border-[var(--border)] @min-[52rem]:w-fit @min-[52rem]:max-w-full @min-[52rem]:grid-cols-[repeat(4,minmax(0,max-content))]">
              {pickerColumn(0, "学校名", (
                clients.map((s) => (
                  <button key={s.id} type="button" onClick={() => selectClient(s.id)} className={rowClass(s.id === clientId)}>
                    <span className="truncate">{s.name}</span>
                    <ChevronRight size={14} aria-hidden className="shrink-0" />
                  </button>
                ))
              ))}
              {pickerColumn(1, "授業", (
                !clientId ? <p className="px-1 text-[var(--muted)] [contain:inline-size]">学校を選ぶと出ます</p>
                : coursesLoading ? (
                  // 読み込み中は、行の形をした薄い箱を出す（読み終えたときに位置がずれないよう、行と同じ高さ）
                  <div role="status" aria-label="授業を読み込み中" className="flex flex-col gap-1">
                    {[0, 1].map((i) => <div key={i} className="h-11 animate-pulse rounded-md bg-[var(--muted)]/10" />)}
                  </div>
                )
                : courseLoadError[clientId] ? (
                  <button type="button" onClick={() => {
                    setCourseLoadError((e) => ({ ...e, [clientId]: false }));
                    loadCourses(clientId);
                  }} className={rowClass(false)}>読み込めませんでした。もう一度読む</button>
                )
                : courses!.length === 0 ? <p className="px-1 text-[var(--muted)] [contain:inline-size]">学校タブで授業を足してください</p>
                : courses!.map((c) => (
                  <button key={c.id} type="button" onClick={() => selectCourse(c)} className={rowClass(c.id === courseId)}>
                    <span className="truncate">{c.name}</span>
                    <ChevronRight size={14} aria-hidden className="shrink-0" />
                  </button>
                ))
              ))}
              {pickerColumn(2, "学期", (
                !course ? <p className="px-1 text-[var(--muted)] [contain:inline-size]">授業を選ぶと出ます</p>
                : TERMS.map((t) => (
                  <button key={t.key} type="button" onClick={() => selectTerm(t.key)} className={rowClass(t.key === term)}>
                    <span className="truncate">{t.label}</span>
                    <ChevronRight size={14} aria-hidden className="shrink-0" />
                  </button>
                ))
              ))}
              {pickerColumn(3, "授業回", (
                !course || !term ? <p className="px-1 text-[var(--muted)] [contain:inline-size]">前期・後期を選ぶと出ます</p>
                : termSessions(course, term) === 0 ? <p className="px-1 text-[var(--muted)] [contain:inline-size]">学校タブで{termLabel(term)}の回数を入れてください</p>
                : Array.from({ length: termSessions(course, term) }, (_, i) => i + 1).map((no) => (
                  <button key={no} type="button" onClick={() => chooseSession(no)} title={plans[no - 1]?.theme} className={rowClass(no === sessionNo)}>
                    {/* 回のタイトルを入れてあれば並べて出す。作成済みの回には印を付ける */}
                    {/* 「第N回」は左寄せのまま幅だけ決め、桁数が変わってもタイトルの始まりをそろえる */}
                    <span className="flex min-w-0 items-baseline gap-1.5">
                      <span className="min-w-[3.25em] shrink-0 tabular-nums">第{no}回</span>
                      {plans[no - 1]?.theme && <span className="truncate">{plans[no - 1].theme}</span>}
                    </span>
                    {course.doneSessions[term].includes(no) && <span className="flex shrink-0 items-center gap-1 text-xs"><Check size={12} strokeWidth={2.5} aria-hidden />作成済み</span>}
                  </button>
                ))
              ), true)}
            </div>
          </div>
        </div>
      )}
      {clients.length === 0 && (
        <p className="text-base text-[var(--muted)]">学校タブで学校と授業を足すと、ここで選べます。選ばずに次へ進んでも作れます。</p>
      )}
      </>, pathParts.join(" › "))}

      {card(1, <>
      {sessionTitle ? (
        // 授業の回を選んでいて、その回のタイトルがあるときは、回のタイトルで固定する（ユーザーの決定、2026-12-01）。
        // 直すときはクライアント画面の「タイトルを入れる」で直す
        <div className="flex flex-col gap-1 text-base">
          <span className="font-bold">タイトル</span>
          <p className="text-base font-bold">{sessionTitle}</p>
          <p className="text-[var(--muted)]">授業回のタイトルを使います。直すときは学校画面の「タイトルを入れる」から直してください。</p>
        </div>
      ) : (
        <label className="flex flex-col gap-1 text-base md:w-3/10">
          <span className="font-bold">
            タイトル
            <span className={`ml-2 ${badgeClass} bg-[var(--danger)]/12 text-[var(--danger-text)]`}>必須</span>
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
      )}

      <label className="flex flex-col gap-1 text-base md:w-3/10">
        <span className="font-bold">サブタイトル <span className={`ml-2 ${badgeClass} bg-[var(--muted)]/12 text-[var(--muted)]`}>任意</span></span>
        <input
          className={inputClass}
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
        />
      </label>

      </>)}

      {card(2, (
        <div className="flex flex-col gap-2 text-base">
          <span className="font-bold">ソースのURL <span className={`ml-2 ${badgeClass} bg-[var(--muted)]/12 text-[var(--muted)]`}>任意</span></span>
          {urlInputs.map((u) => (
            <div key={u.id} className="flex items-center gap-2 md:w-1/2">
              <input
                className={inputClass}
                value={u.text}
                onChange={(e) => {
                  setUrlInputs((list) => list.map((x) => (x.id === u.id ? { ...x, text: e.target.value } : x)));
                  setCheckedUrlIds((ids) => {
                    if (!ids.has(u.id)) return ids;
                    const next = new Set(ids);
                    next.delete(u.id);
                    return next;
                  });
                }}
                onBlur={() => setCheckedUrlIds((ids) => new Set(ids).add(u.id))}
                placeholder="https://"
                inputMode="url"
              />
              <button
                type="button"
                className="shrink-0 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-sm transition-transform active:scale-95 disabled:opacity-30"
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
              className="w-fit rounded-lg border border-[var(--border)] px-4 py-2 text-base transition-transform hover:border-[var(--accent)] active:scale-[0.98]"
              onClick={() => setUrlInputs((list) => [...list, { id: nextId.current++, text: "" }])}
            >
              ＋ URLを追加
            </button>
          )}
          {shownBadUrl && <p className="text-base text-red-600">http:// か https:// で始まるURLにしてください。</p>}
        </div>
      ))}

      {card(3, <>
      <div className="flex flex-col gap-4 text-base">
        {/* テンプレートから選ぶ欄は、構成を埋める入口なので上に置く */}
        {templates.length > 0 && (
          <div className="w-full sm:w-56">
            <OriginalDropdown
              value={templateId}
              onChange={applyTemplate}
              options={templates.map((t) => ({ value: t.id, label: t.name }))}
              placeholder="テンプレートから選ぶ"
            />
          </div>
        )}

        <OutlineEditor sections={sectionInputs} setSections={setSectionInputs} nextId={nextId} />

        {/* テンプレートに保存・AI の提案は、構成を入れ終えてから使うので下に置く（ユーザーの指示、2026-12-01） */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (saving ? setSaving(false) : openSaveTemplate())}
            disabled={sections.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base transition-[transform,border-color] duration-150 hover:border-[var(--accent)] active:scale-95 disabled:opacity-40"
          >
            <Save size={16} aria-hidden />
            テンプレートに保存
          </button>
          <button
            type="button"
            onClick={handlePropose}
            disabled={proposing || loading}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--accent)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--accent)] transition-[transform,background-color] duration-150 hover:bg-[var(--accent)]/8 active:scale-95 disabled:opacity-50"
          >
            {proposing ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />}
            {proposing ? "提案を考えています…" : "AI に構成を提案してもらう"}
          </button>
        </div>

        {/* テンプレートに保存する名前の入力欄（「テンプレートに保存」を押したときだけ出す） */}
        {saving && (
          <div className="animate-in fade-in slide-in-from-top-1 flex flex-col gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 duration-200">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-48 flex-1">
                <input
                  className={inputClass}
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  maxLength={MAX_TEMPLATE_NAME}
                  placeholder="テンプレート名"
                  aria-label="テンプレート名"
                  autoFocus
                />
              </div>
              <button
                type="button"
                onClick={() => setSaving(false)}
                disabled={isSavingTemplate}
                className="rounded-lg border border-[var(--border)] px-4 py-2 text-base transition-transform active:scale-95 disabled:opacity-50"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={requestSaveTemplate}
                disabled={isSavingTemplate || templateName.trim() === "" || sections.length === 0}
                className="rounded-lg bg-[var(--accent)] px-4 py-2 text-base text-[var(--accent-foreground)] transition-transform active:scale-95 disabled:opacity-50"
              >
                {isSavingTemplate ? "保存中…" : "保存"}
              </button>
            </div>
            {templateError && <p className="text-base text-red-600">{templateError}</p>}
          </div>
        )}

        {proposalError && <p className="text-base text-red-600">{proposalError}</p>}
        {proposal && <ProposalDiff proposal={proposal} current={sections} onAdopt={adoptProposal} onDismiss={() => setProposal(null)} />}

      </div>

      {confirmingOverwrite && (
        <ConfirmDialog
          message={`テンプレート「${templateName.trim()}」はすでにあります。今の中項目で上書きしますか？`}
          confirmLabel="上書きする"
          onConfirm={saveTemplate}
          onCancel={() => setConfirmingOverwrite(false)}
        />
      )}
      </>)}
      </div>

      {/* 作成ボタンは画面の下に固定する（枠が縦に長く、ボタンが隠れるため）。スマホは下部タブバーの上 */}
      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[5] -mx-2 flex flex-col gap-2 rounded-xl bg-[var(--surface)] p-3 shadow-[0_4px_24px_rgba(15,23,42,0.10)] md:bottom-4">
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
        {!loading && blockReason && <p className="text-sm text-[var(--danger-text)]">{blockReason}</p>}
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

/**
 * AI の構成の提案を、今の構成との違いが分かる形で出す。足される中項目・小項目は緑の「追加」、
 * 提案で外れる今の中項目は赤の取り消し線で示す
 */
function ProposalDiff({
  proposal,
  current,
  onAdopt,
  onDismiss,
}: {
  proposal: { sections: Outline[]; comment: string };
  current: Outline[];
  onAdopt: () => void;
  onDismiss: () => void;
}) {
  const now = new Map(current.map((o) => [o.heading, o]));
  const removed = current.filter((o) => !proposal.sections.some((p) => p.heading === o.heading));
  const added = "rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700";
  return (
    <div className="animate-in fade-in slide-in-from-top-1 flex flex-col gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-4 duration-200">
      <p className="flex items-center gap-1.5 font-bold text-[var(--accent)]">
        <Sparkles size={16} aria-hidden />
        AI の提案
      </p>
      {proposal.comment && <p className="leading-relaxed">{proposal.comment}</p>}
      <ol className="flex flex-col gap-2">
        {proposal.sections.map((o, i) => {
          const before = now.get(o.heading);
          return (
            <li key={i} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full num-center tabular-nums bg-[var(--accent)] text-[11px] font-bold text-[var(--accent-foreground)]">{i + 1}</span>
                <span className="font-medium">{o.heading}</span>
                {!before && <span className={added}>追加</span>}
              </div>
              {o.subheadings.length > 0 && (
                <ul className="mt-1.5 ml-8 flex flex-col gap-1 text-[var(--muted)]">
                  {o.subheadings.map((sub, j) => (
                    <li key={j} className="flex items-center gap-2">
                      <span>・{sub}</span>
                      {before && !before.subheadings.includes(sub) && <span className={added}>追加</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {removed.length > 0 && (
        <p className="text-sm text-red-600">
          外れる中項目: {removed.map((o) => <span key={o.heading} className="mr-2 line-through">{o.heading}</span>)}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDismiss} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm transition-transform active:scale-95">
          使わない
        </button>
        <button type="button" onClick={onAdopt} className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95">
          この構成にする
        </button>
      </div>
    </div>
  );
}
