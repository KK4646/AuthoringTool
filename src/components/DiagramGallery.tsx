"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { renderAuto } from "@/lib/diagram/html";
import { renderSpec } from "@/lib/diagram/render";
import { SAMPLES } from "@/lib/diagram/samples";
import { DiagramSpecSchema, type DiagramSpec } from "@/lib/diagram/spec";

// 実際の図の枠の大きさ（インチ × 100）の例：狭い・標準・横長
const SIZES: [number, number][] = [
  [450, 470],
  [660, 540],
  [1130, 540],
  [1170, 570], // 図解（全画面）
];

// image: 今の pptx の作り方（SVG を画像として読む。Web フォントが効かない）／server: B案の試作（サーバーのブラウザで撮る）
type Engine = "html" | "svg" | "image" | "server";

const buttonClass = (active: boolean) =>
  `rounded-full border px-4 py-1.5 text-sm transition-transform active:scale-95 ${
    active ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]" : "border-[var(--border)]"
  }`;

// サーバーで撮った PNG を取ってくる（B案の試作）。かかった時間も出す
function ServerImage({ spec, W, H }: { spec: DiagramSpec; W: number; H: number }) {
  const [state, setState] = useState<{ url?: string; ms?: string; error?: string }>({});
  useEffect(() => {
    let url = "";
    fetch("/api/diagram-png", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spec, W, H }) })
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `失敗（${res.status}）`);
        url = URL.createObjectURL(await res.blob());
        setState({ url, ms: res.headers.get("X-Render-Ms") ?? "" });
      })
      .catch((e) => setState({ error: e instanceof Error ? e.message : "失敗しました" }));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [spec, W, H]);
  if (state.error) return <p className="p-3 text-sm text-red-300">{state.error}</p>;
  if (!state.url) return <p className="p-3 text-sm text-white/70">描いています…</p>;
  return (
    <div className="relative h-full w-full">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={state.url} alt="" className="h-full w-full object-contain" />
      <span className="absolute right-1 top-1 rounded bg-black/50 px-1.5 text-xs text-white">{state.ms}ms</span>
    </div>
  );
}

function Cell({ spec, W, H, engine }: { spec: DiagramSpec; W: number; H: number; engine: Engine }) {
  const result = useMemo(() => (engine === "svg" ? renderSpec(spec, W, H) : renderAuto(spec, W, H)), [spec, W, H, engine]);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-[var(--muted)]">
        {W / 100} × {H / 100} インチ
        {result.ok ? `・文字 ${result.fontSize.toFixed(0)}・${result.svg.includes("foreignObject") ? "HTML版" : "SVG版"}` : "・描けません"}
      </p>
      <div className="overflow-hidden rounded-lg" style={{ background: "#24365A", aspectRatio: `${W} / ${H}` }}>
        {engine === "server" ? (
          <ServerImage spec={spec} W={W} H={H} />
        ) : result.ok && engine === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`} alt="" className="h-full w-full object-contain" />
        ) : result.ok ? (
          <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: result.svg }} />
        ) : (
          <p className="p-3 text-sm text-red-300">{result.error}</p>
        )}
      </div>
    </div>
  );
}

/**
 * 図解のサンプルを、実際の枠の大きさで並べて見る開発用の部品（API は使わない）。
 * 描き方（HTML版・SVG版）を切り替えたり、図のデータ（JSON）を貼って試したりできる
 */
export function DiagramGallery() {
  const [engine, setEngine] = useState<Engine>("html");
  // HTML版はブラウザの DOM が要るので、サーバーでは描かず、画面に出てから描く
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [text, setText] = useState("");
  const [custom, setCustom] = useState<{ spec?: DiagramSpec; error?: string }>({});

  function tryCustom() {
    try {
      const parsed = DiagramSpecSchema.safeParse(JSON.parse(text));
      setCustom(parsed.success ? { spec: parsed.data } : { error: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` });
    } catch {
      setCustom({ error: "JSON の形になっていません" });
    }
  }

  const samples = useMemo(
    () => Object.entries(SAMPLES).map(([name, raw]) => ({ name, spec: DiagramSpecSchema.parse(raw) })),
    [],
  );

  if (!mounted) return null;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass(engine === "html")} onClick={() => setEngine("html")}>
          HTML版（画面と同じ）
        </button>
        <button type="button" className={buttonClass(engine === "svg")} onClick={() => setEngine("svg")}>
          SVG版（サーバーの検査用）
        </button>
        <button type="button" className={buttonClass(engine === "image")} onClick={() => setEngine("image")}>
          画像（今のpptxの作り方）
        </button>
        <button type="button" className={buttonClass(engine === "server")} onClick={() => setEngine("server")}>
          サーバーで撮った画像（B案）
        </button>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">図のデータ（JSON）を貼って試す</h2>
        <textarea
          className="min-h-32 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--accent)]"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='{"type":"pie","unit":"%","items":[{"label":"A","value":60},{"label":"B","value":40}]}'
        />
        <button type="button" className="w-fit rounded-full bg-[var(--accent)] px-5 py-2 text-sm text-[var(--accent-foreground)] transition-transform active:scale-95" onClick={tryCustom}>
          描く
        </button>
        {custom.error && <p className="text-sm text-red-600">{custom.error}</p>}
        {custom.spec && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {SIZES.map(([W, H]) => (
              <Cell key={`${W}x${H}`} spec={custom.spec!} W={W} H={H} engine={engine} />
            ))}
          </div>
        )}
      </section>

      {samples.map(({ name, spec }) => (
        <section key={name} className="flex flex-col gap-3">
          <h2 className="font-semibold">{name}</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {SIZES.map(([W, H]) => (
              <Cell key={`${W}x${H}`} spec={spec} W={W} H={H} engine={engine} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
