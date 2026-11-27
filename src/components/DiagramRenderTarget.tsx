"use client";

import { useEffect, useState } from "react";
import { renderAuto } from "@/lib/diagram/html";
import { DiagramSpecSchema } from "@/lib/diagram/spec";

/**
 * URL の # に入った {spec, W, H}（JSON を base64url にしたもの）を、W×H の枠に描く。
 * 描き終えてフォントも読み終えたら data-ready を付ける（サーバーのブラウザはこれを待って撮る）
 */
export function DiagramRenderTarget() {
  const [state, setState] = useState<{ svg?: string; W: number; H: number; error?: string }>({ W: 0, H: 0 });

  useEffect(() => {
    // 背景を透明にして撮る（スライドの背景画像の上に重ねるため）
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    // 開発中に画面の隅に出る Next.js の印が写り込まないよう隠す
    const hide = document.createElement("style");
    hide.textContent = "nextjs-portal{display:none!important}";
    document.head.appendChild(hide);
    (async () => {
      try {
        const raw = location.hash.slice(1).replace(/-/g, "+").replace(/_/g, "/");
        const { spec, W, H } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))));
        const parsed = DiagramSpecSchema.safeParse(spec);
        if (!parsed.success) throw new Error("図のデータの形が違います");
        // 文字の幅を測る前にフォントを読み終えておく（読む前に測ると折り返しがずれる）
        await document.fonts.ready;
        const result = renderAuto(parsed.data, W, H);
        setState(result.ok ? { svg: result.svg, W, H } : { error: result.error, W, H });
      } catch (e) {
        setState({ error: e instanceof Error ? e.message : "描けませんでした", W: 0, H: 0 });
      }
    })();
  }, []);

  if (state.error) return <p id="diagram" data-error={state.error}>{state.error}</p>;
  if (!state.svg) return null;
  return (
    <div
      id="diagram"
      data-ready
      style={{ width: state.W, height: state.H, background: "transparent" }}
      className="[&>svg]:h-full [&>svg]:w-full"
      dangerouslySetInnerHTML={{ __html: state.svg }}
    />
  );
}
