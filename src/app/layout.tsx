import type { Metadata, Viewport } from "next";
import { M_PLUS_1, Noto_Sans_JP } from "next/font/google";
import { BottomTabBar } from "@/components/BottomTabBar";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { listClients } from "@/lib/slides/courses";
import { DEFAULT_ACCENT_COLOR } from "@/lib/colors";
import "./globals.css";
import { Toaster } from "@/components/Toaster";

// 画面の文字とスライドのプレビューの両方に使う角ゴシック体（pptx と同じフォント。config/layout.json の fontFace）
const notoSansJp = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

// 左のタブ・下部のタブバーの文字だけに使う、少し遊び心のある角ゴシック体（ユーザーの指示、2026-11-28）
const mPlus1 = M_PLUS_1({
  variable: "--font-mplus1",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

export const metadata: Metadata = {
  title: "スライドメーカー",
  description: "テーマと中項目からWeb検索して、背景画像に合わせたpptxを作る",
};

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getAuthUser();
  // 左のタブのクライアントタブの下に、クライアントごとのページを子タブとして出す
  const clients = user ? await listClients(await createClient()) : [];

  return (
    <html
      lang="ja"
      className={`${notoSansJp.variable} ${mPlus1.variable} h-full antialiased`}
      // テーマカラーはブルーで固定（設定画面では選ばない。../CLAUDE.md の「既知の差異」）
      style={{ "--accent": DEFAULT_ACCENT_COLOR } as React.CSSProperties}
    >
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        <div
          className={
            user
              ? "flex flex-1 flex-col md:w-full md:flex-row md:items-start"
              : "flex flex-1 flex-col"
          }
        >
          {user && (
            <BottomTabBar
              subTabs={{ "/clients": clients.map((c) => ({ href: `/clients/${c.id}`, label: c.name })) }}
              footer={
                <form action="/auth/signout" method="post">
                  <button className="w-full px-8 py-4 text-left text-xl transition-colors duration-150 hover:bg-[var(--accent)]/25 hover:text-[var(--accent)] active:scale-[0.98]">
                    ログアウト
                  </button>
                </form>
              }
            />
          )}
          <div
            className={
              user
                ? "flex min-w-0 flex-1 flex-col pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0 md:px-6"
                : "flex flex-1 flex-col"
            }
          >
            {children}
          </div>
        </div>
        <Toaster />
      </body>
    </html>
  );
}
