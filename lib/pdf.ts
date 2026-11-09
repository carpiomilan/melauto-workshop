// SERVER ONLY. Turns one of our own print pages into a PDF by opening it in headless Chrome
// as the signed-in staff member (their cookies), so the emailed PDF is exactly the printout.
// On Vercel: @sparticuz/chromium. Locally: the Mac's Chrome (or CHROME_PATH).

export async function pdfOfPage(url: string, cookies: { name: string; value: string }[]): Promise<Buffer> {
  const puppeteer = (await import("puppeteer-core")).default;
  let executablePath: string;
  let args: string[];
  if (process.env.VERCEL) {
    const chromium = (await import("@sparticuz/chromium")).default;
    executablePath = await chromium.executablePath();
    args = chromium.args;
  } else {
    executablePath = process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    args = [];
  }
  const browser = await puppeteer.launch({ executablePath, args, headless: true });
  try {
    const u = new URL(url);
    await browser.setCookie(...cookies.map((c) => ({ name: c.name, value: c.value, domain: u.hostname, path: "/", secure: u.protocol === "https:" })));
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle0", timeout: 30_000 });
    await page.waitForSelector("table", { timeout: 15_000 }); // the streamed document is in
    return Buffer.from(await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true }));
  } finally {
    await browser.close();
  }
}
