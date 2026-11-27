import puppeteer, { type Browser } from "puppeteer-core";

// B案の試作：サーバーで本物のブラウザ（Chrome）を動かし、画面と同じ描き方の図を PNG にする。
// 手元の Mac は入っている Google Chrome を、Vercel（Linux）は @sparticuz/chromium を使う
const MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

let browserPromise: Promise<Browser> | null = null;

async function launch(): Promise<Browser> {
  if (process.platform === "darwin") {
    return puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? MAC_CHROME, headless: true });
  }
  const chromium = (await import("@sparticuz/chromium")).default;
  return puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: true });
}

// 起動は重いので、同じサーバーの中では1つを使い回す
function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = launch().catch((e) => {
      browserPromise = null;
      throw e;
    });
  }
  return browserPromise;
}

/** 図のデータを origin の /render/diagram で描き、透明な背景の PNG にする。scale は画素の倍率 */
export async function screenshotDiagram(origin: string, spec: unknown, W: number, H: number, scale = 2): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: Math.ceil(W) + 20, height: Math.ceil(H) + 20, deviceScaleFactor: scale });
    const hash = Buffer.from(JSON.stringify({ spec, W, H })).toString("base64url");
    await page.goto(`${origin}/render/diagram#${hash}`, { waitUntil: "networkidle0", timeout: 30_000 });
    await page.waitForSelector("#diagram", { timeout: 15_000 });
    const error = await page.$eval("#diagram", (el) => el.getAttribute("data-error"));
    if (error) throw new Error(error);
    await page.waitForSelector("#diagram[data-ready]", { timeout: 15_000 });
    const el = await page.$("#diagram[data-ready]");
    const png = await el!.screenshot({ type: "png", omitBackground: true });
    return Buffer.from(png);
  } finally {
    await page.close();
  }
}
